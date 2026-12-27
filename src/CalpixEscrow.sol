// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, euint128, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {IPriceFeed} from "./interfaces/IPriceFeed.sol";

contract CalpixEscrow is ZamaMultiChainConfig {
    enum Status {
        None,
        Open,
        Active,
        MarginCall,
        Liquidatable,
        Liquidated,
        Closed
    }

    enum Check {
        None,
        Call,
        Liquidation,
        Close,
        Seize
    }

    struct CheckBudget {
        uint64 windowStart;
        uint8 used;
    }

    struct OpenParams {
        address borrower;
        address auditor;
        uint64 auditorUntil;
        address collateralToken;
        address debtToken;
        address priceFeed;
        uint32 cureWindow;
        uint32 term;
        uint32 maxPriceAge;
        uint16 penaltyBps;
    }

    struct Terms {
        address lender;
        address borrower;
        IERC7984 collateralToken;
        IERC7984 debtToken;
        IPriceFeed priceFeed;
        uint32 cureWindow;
        uint32 term;
        uint32 maxPriceAge;
        uint16 penaltyBps;
        uint64 collateralScale;
        uint64 debtScale;
    }

    struct Book {
        euint64 principal;
        euint64 fee;
        euint64 collateral;
        euint64 debt;
        euint64 initBps;
        euint64 callBps;
        euint64 liqBps;
        euint64 totalCap;
    }

    struct Pending {
        Check kind;
        uint64 requestedAt;
        uint64 publishedAt;
        uint64 seq;
        ebool result;
    }

    struct Closing {
        uint64 requestedAt;
        ebool result;
    }

    struct Seizing {
        uint64 requestedAt;
        uint64 seq;
        bool atCall;
        ebool result;
        euint64 seize;
        euint64 refund;
    }

    struct Auditor {
        address account;
        uint64 until;
        address proposed;
        uint64 proposedUntil;
    }

    struct Agreement {
        Terms terms;
        Book book;
        mapping(address requester => Pending) pending;
        Closing closing;
        Seizing seizing;
        Auditor auditor;
        Status status;
        bool accepted;
        uint64 cureDeadline;
        uint64 dueAt;
        uint64 checkSeq;
        uint64 coveredSeq;
        uint64 shortSeq;
        uint64 liquidateFrom;
    }

    uint256 public constant BPS = 10_000;
    uint64 public constant MAX_RATIO_BPS = 1_000_000;
    uint256 public constant MAX_PENALTY_BPS = 2_000;
    uint256 public constant REQUEST_TTL = 1 hours;
    uint256 public constant SEIZE_RETRY_AFTER = 2 hours;
    uint256 public constant SEAL_TTL = 15 minutes;
    uint256 public constant CHECKS_PER_HOUR = 6;
    uint256 public constant CHECK_WINDOW = 1 hours;
    uint64 public constant MAX_PRINCIPAL = 1 << 62;
    uint256 public constant DEBT_PRICE_SCALE = 1e8;
    uint256 public constant MAX_PRICE_AGE = 1 days;
    uint8 public constant MAX_DECIMALS_GAP = 5;

    uint256 public agreementCount;
    mapping(address token => bool) public isListedToken;

    mapping(uint256 => Agreement) private _agreements;
    mapping(address borrower => mapping(address debtToken => euint128)) private _owed;
    mapping(uint256 id => mapping(address requester => CheckBudget)) private _budget;

    event Opened(
        uint256 indexed id, address indexed lender, address indexed borrower, address collateralToken, address debtToken
    );
    event Accepted(uint256 indexed id);
    event Cancelled(uint256 indexed id);
    event CollateralPosted(uint256 indexed id);
    event CollateralWithdrawn(uint256 indexed id);
    event Drawn(uint256 indexed id);
    event Repaid(uint256 indexed id);
    event CheckSealed(uint256 indexed id, Check kind, bytes32 resultHandle);
    event CheckRequested(uint256 indexed id, Check kind, bytes32 resultHandle);
    event CheckCancelled(uint256 indexed id, Check kind);
    event CheckSettled(uint256 indexed id, Check kind, bool result, Status status);
    event AuditorProposed(uint256 indexed id, address indexed auditor, uint64 until);
    event AuditorSet(uint256 indexed id, address indexed auditor, uint64 until);

    error InvalidParty();
    error InvalidTerms();
    error NotLender();
    error NotBorrower();
    error NotParty();
    error NotAccepted();
    error WrongStatus();
    error CheckPending();
    error NoPendingCheck();
    error NotPublished();
    error AlreadyPublished();
    error RequestExpired();
    error StalePrice();
    error InvalidPrice();
    error UnknownAgreement();
    error TermsChanged();
    error CheckLimit();
    error Superseded();
    error SeizureCooldown();
    error PastDue();
    error UnlistedToken();
    error ForeignAmount();

    constructor(address[] memory tokens) {
        for (uint256 i; i < tokens.length; ++i) {
            if (tokens[i].code.length == 0) revert UnlistedToken();
            isListedToken[tokens[i]] = true;
        }
    }

    function open(
        OpenParams calldata p,
        externalEuint64 principal,
        externalEuint64 fee,
        externalEuint64 initBps,
        externalEuint64 callBps,
        externalEuint64 liqBps,
        externalEuint64 totalCap,
        bytes calldata proof
    ) external returns (uint256 id) {
        if (p.borrower == address(0) || p.borrower == msg.sender) revert InvalidParty();
        if (p.auditor == msg.sender || p.auditor == p.borrower) revert InvalidParty();
        if (!isListedToken[p.collateralToken] || !isListedToken[p.debtToken]) revert UnlistedToken();
        if (p.priceFeed == address(0)) revert InvalidTerms();
        if (p.penaltyBps > MAX_PENALTY_BPS || p.cureWindow == 0 || p.term == 0) revert InvalidTerms();
        if (p.maxPriceAge == 0 || p.maxPriceAge > MAX_PRICE_AGE) revert InvalidTerms();
        (uint64 collateralScale, uint64 debtScale) = _scales(p.collateralToken, p.debtToken);
        if (p.auditor != address(0) && p.auditorUntil <= block.timestamp) revert InvalidTerms();

        id = ++agreementCount;
        Agreement storage a = _agreements[id];
        a.terms = Terms({
            lender: msg.sender,
            borrower: p.borrower,
            collateralToken: IERC7984(p.collateralToken),
            debtToken: IERC7984(p.debtToken),
            priceFeed: IPriceFeed(p.priceFeed),
            cureWindow: p.cureWindow,
            term: p.term,
            maxPriceAge: p.maxPriceAge,
            penaltyBps: p.penaltyBps,
            collateralScale: collateralScale,
            debtScale: debtScale
        });
        a.status = Status.Open;
        a.auditor.proposed = p.auditor;
        a.auditor.proposedUntil = p.auditorUntil;

        euint64 init = FHE.min(FHE.fromExternal(initBps, proof), MAX_RATIO_BPS);
        euint64 call_ = FHE.min(FHE.fromExternal(callBps, proof), init);
        euint64 liq = FHE.min(FHE.fromExternal(liqBps, proof), call_);

        euint64 lent = FHE.min(FHE.fromExternal(principal, proof), MAX_PRINCIPAL);
        a.book.principal = _share(a, lent);
        a.book.fee = _share(a, FHE.min(FHE.fromExternal(fee, proof), lent));
        a.book.initBps = _share(a, init);
        a.book.callBps = _share(a, call_);
        a.book.liqBps = _share(a, liq);
        a.book.totalCap = _share(a, FHE.fromExternal(totalCap, proof));
        a.book.collateral = _share(a, FHE.asEuint64(0));
        a.book.debt = _share(a, FHE.asEuint64(0));

        emit Opened(id, msg.sender, p.borrower, p.collateralToken, p.debtToken);
        if (p.auditor != address(0)) emit AuditorProposed(id, p.auditor, p.auditorUntil);
    }

    function accept(uint256 id, bytes32 termsHash) external {
        Agreement storage a = _borrowerOnly(id);
        _requireStatus(a, _bit(Status.Open));
        if (a.accepted) revert WrongStatus();
        if (termsHash != _termsHash(a)) revert TermsChanged();
        a.accepted = true;
        _applyProposedAuditor(id, a);
        emit Accepted(id);
    }

    function cancel(uint256 id) external {
        Agreement storage a = _get(id);
        if (msg.sender != a.terms.lender) revert NotLender();
        _requireStatus(a, _bit(Status.Open));
        _beforeBookChange(id, a);

        euint64 collateral = a.book.collateral;
        a.book.collateral = _share(a, FHE.asEuint64(0));
        a.status = Status.Closed;
        _push(a.terms.collateralToken, a.terms.borrower, collateral);
        emit Cancelled(id);
    }

    function postCollateral(uint256 id, externalEuint64 amount, bytes calldata proof) external {
        Agreement storage a = _acceptedBorrowerOnly(id);
        _requireStatus(a, _bit(Status.Open) | _bit(Status.Active) | _bit(Status.MarginCall) | _bit(Status.Liquidatable));
        _beforeBookChange(id, a);

        euint64 requested = FHE.fromExternal(amount, proof);
        IERC7984 token = a.terms.collateralToken;
        FHE.allowTransient(requested, address(token));
        euint64 received = _own(token, token.confidentialTransferFrom(msg.sender, address(this), requested));
        a.book.collateral = _share(a, FHE.add(a.book.collateral, received));
        emit CollateralPosted(id);
    }

    function draw(uint256 id) external {
        Agreement storage a = _acceptedBorrowerOnly(id);
        _requireStatus(a, _bit(Status.Open));
        _beforeBookChange(id, a);

        euint64 owed = FHE.add(a.book.principal, a.book.fee);
        euint128 total = _owedBy(a);
        ebool covered = FHE.and(
            _covers(a, a.book.collateral, owed, a.book.initBps, _price(a)),
            FHE.le(FHE.add(total, FHE.asEuint128(owed)), FHE.asEuint128(a.book.totalCap))
        );
        euint64 amount = FHE.select(covered, a.book.principal, FHE.asEuint64(0));

        IERC7984 token = a.terms.debtToken;
        FHE.allowTransient(amount, address(token));
        euint64 paid = _own(token, token.confidentialTransferFrom(a.terms.lender, a.terms.borrower, amount));

        euint64 fee = FHE.select(FHE.gt(paid, uint64(0)), a.book.fee, FHE.asEuint64(0));
        euint64 debt = FHE.add(paid, fee);
        a.book.debt = _share(a, debt);
        _setOwed(a, FHE.add(total, FHE.asEuint128(debt)));
        a.status = Status.Active;
        a.dueAt = uint64(block.timestamp + a.terms.term);
        emit Drawn(id);
    }

    function withdrawCollateral(uint256 id, externalEuint64 amount, bytes calldata proof) external {
        Agreement storage a = _acceptedBorrowerOnly(id);
        _requireStatus(a, _bit(Status.Open) | _bit(Status.Active));
        _beforeBookChange(id, a);

        euint64 requested = FHE.fromExternal(amount, proof);
        ebool held = FHE.le(requested, a.book.collateral);
        euint64 remaining = FHE.sub(a.book.collateral, FHE.select(held, requested, FHE.asEuint64(0)));
        ebool ok = FHE.and(held, _covers(a, remaining, a.book.debt, a.book.initBps, _price(a)));
        if (a.status == Status.Active) {
            if (block.timestamp > a.dueAt) revert PastDue();
            ok = FHE.and(ok, FHE.not(_overCap(a)));
        }
        euint64 released = FHE.select(ok, requested, FHE.asEuint64(0));

        a.book.collateral = _share(a, FHE.sub(a.book.collateral, released));
        _push(a.terms.collateralToken, msg.sender, released);
        emit CollateralWithdrawn(id);
    }

    function repay(uint256 id, externalEuint64 amount, bytes calldata proof) external {
        Agreement storage a = _acceptedBorrowerOnly(id);
        _requireStatus(a, _bit(Status.Active) | _bit(Status.MarginCall) | _bit(Status.Liquidatable));
        _beforeBookChange(id, a);

        euint64 capped = FHE.min(FHE.fromExternal(amount, proof), a.book.debt);
        IERC7984 token = a.terms.debtToken;
        FHE.allowTransient(capped, address(token));
        euint64 paid = _own(token, token.confidentialTransferFrom(msg.sender, a.terms.lender, capped));

        a.book.debt = _share(a, FHE.sub(a.book.debt, paid));
        _setOwed(a, FHE.sub(_owedBy(a), FHE.asEuint128(paid)));
        emit Repaid(id);
    }

    function requestCheck(uint256 id, Check kind) external {
        Agreement storage a = _get(id);
        if (kind == Check.Close) return _requestClose(id, a);
        if (msg.sender != a.terms.lender && msg.sender != a.terms.borrower) revert NotParty();
        _requireNoLiveSeize(a);
        _spendCheck(id);

        ebool result;
        if (kind == Check.Call) {
            _requireStatus(a, _bit(Status.Active) | _bit(Status.MarginCall) | _bit(Status.Liquidatable));
            result = _shortAtCall(a);
        } else if (kind == Check.Liquidation) {
            _requireStatus(a, _bit(Status.Active) | _bit(Status.MarginCall));
            result = _shortAtLiquidation(a);
        } else {
            revert InvalidTerms();
        }
        _shareBit(a, result);
        a.pending[msg.sender] = Pending({
            kind: kind, requestedAt: uint64(block.timestamp), publishedAt: 0, seq: ++a.checkSeq, result: result
        });
        emit CheckSealed(id, kind, FHE.toBytes32(result));
    }

    function publish(uint256 id) external {
        Agreement storage a = _get(id);
        if (msg.sender != a.terms.lender && msg.sender != a.terms.borrower) revert NotParty();
        Pending storage p = a.pending[msg.sender];
        if (p.kind == Check.None) revert NoPendingCheck();
        if (p.publishedAt != 0) revert AlreadyPublished();
        if (block.timestamp > p.requestedAt + SEAL_TTL) revert RequestExpired();
        FHE.makePubliclyDecryptable(p.result);
        p.publishedAt = uint64(block.timestamp);
        emit CheckRequested(id, p.kind, FHE.toBytes32(p.result));
    }

    function liquidate(uint256 id) external {
        Agreement storage a = _get(id);
        if (msg.sender != a.terms.lender) revert NotLender();
        _requireStatus(a, _bit(Status.Liquidatable));
        _requireNoLiveSeize(a);
        if (block.timestamp < a.liquidateFrom) revert SeizureCooldown();
        a.liquidateFrom = uint64(block.timestamp + SEIZE_RETRY_AFTER);

        uint256 price = _price(a);
        bool atCall = _cureWindowOver(a);
        ebool stillShort = atCall ? _shortAtCall(a) : _shortAtLiquidation(a);

        euint128 owed = FHE.mul(
            FHE.asEuint128(a.book.debt), uint128(DEBT_PRICE_SCALE * (BPS + a.terms.penaltyBps) * a.terms.debtScale)
        );
        euint128 seize128 = FHE.div(owed, uint128(price * BPS * a.terms.collateralScale));
        euint64 seize = FHE.asEuint64(FHE.min(seize128, FHE.asEuint128(a.book.collateral)));
        euint64 refund = FHE.sub(a.book.collateral, seize);

        FHE.allowThis(seize);
        FHE.allowThis(refund);
        _shareBit(a, stillShort);
        FHE.makePubliclyDecryptable(stillShort);
        a.seizing = Seizing({
            requestedAt: uint64(block.timestamp),
            seq: ++a.checkSeq,
            atCall: atCall,
            result: stillShort,
            seize: seize,
            refund: refund
        });
        emit CheckRequested(id, Check.Seize, FHE.toBytes32(stillShort));
    }

    function settle(uint256 id, address requester, bool result, bytes calldata decryptionProof) external {
        Agreement storage a = _get(id);
        Pending memory p = a.pending[requester];
        if (p.kind == Check.None) revert NoPendingCheck();
        if (p.publishedAt == 0) revert NotPublished();
        if (block.timestamp > p.requestedAt + REQUEST_TTL) revert RequestExpired();
        _requireNoLiveSeize(a);
        _requireStatus(a, _bit(Status.Active) | _bit(Status.MarginCall) | _bit(Status.Liquidatable));

        _verify(p.result, result, decryptionProof);
        delete a.pending[requester];

        if (p.kind == Check.Call) _settleCall(a, p.seq, result);
        else _settleLiquidation(a, p.seq, result);

        emit CheckSettled(id, p.kind, result, a.status);
    }

    function settleSeize(uint256 id, bool short, bytes calldata decryptionProof) external {
        Agreement storage a = _get(id);
        Seizing memory s = a.seizing;
        if (s.requestedAt == 0) revert NoPendingCheck();
        if (block.timestamp > s.requestedAt + REQUEST_TTL) revert RequestExpired();

        _verify(s.result, short, decryptionProof);
        delete a.seizing;

        if (short) {
            _seize(a, s);
        } else {
            a.liquidateFrom = 0;
            _returnFromLiquidatable(a, s);
        }
        emit CheckSettled(id, Check.Seize, short, a.status);
    }

    function settleClose(uint256 id, bool repaid, bytes calldata decryptionProof) external {
        Agreement storage a = _get(id);
        Closing memory c = a.closing;
        if (c.requestedAt == 0) revert NoPendingCheck();
        if (block.timestamp > c.requestedAt + REQUEST_TTL) revert RequestExpired();

        _verify(c.result, repaid, decryptionProof);
        delete a.closing;

        if (repaid) {
            _clearChecks(a);
            euint64 collateral = a.book.collateral;
            a.book.collateral = _share(a, FHE.asEuint64(0));
            a.status = Status.Closed;
            a.cureDeadline = 0;
            _push(a.terms.collateralToken, a.terms.borrower, collateral);
        }
        emit CheckSettled(id, Check.Close, repaid, a.status);
    }

    function proposeAuditor(uint256 id, address auditor, uint64 until) external {
        Agreement storage a = _get(id);
        if (msg.sender != a.terms.lender) revert NotLender();
        if (auditor == address(0) || auditor == a.terms.lender || auditor == a.terms.borrower) revert InvalidParty();
        if (until <= block.timestamp) revert InvalidTerms();
        a.auditor.proposed = auditor;
        a.auditor.proposedUntil = until;
        emit AuditorProposed(id, auditor, until);
    }

    function acceptAuditor(uint256 id, address expected, uint64 expectedUntil) external {
        Agreement storage a = _borrowerOnly(id);
        if (a.auditor.proposed == address(0)) revert InvalidParty();
        if (a.auditor.proposed != expected || a.auditor.proposedUntil != expectedUntil) revert TermsChanged();
        _applyProposedAuditor(id, a);
    }

    function removeAuditor(uint256 id) external {
        Agreement storage a = _get(id);
        if (msg.sender != a.terms.lender && msg.sender != a.terms.borrower) revert NotParty();
        delete a.auditor;
        emit AuditorSet(id, address(0), 0);
    }

    function statusOf(uint256 id) external view returns (Status) {
        return _agreements[id].status;
    }

    function isAccepted(uint256 id) external view returns (bool) {
        return _agreements[id].accepted;
    }

    function termsOf(uint256 id) external view returns (Terms memory) {
        return _agreements[id].terms;
    }

    function cureDeadlineOf(uint256 id) external view returns (uint64) {
        return _agreements[id].cureDeadline;
    }

    function auditorOf(uint256 id) external view returns (Auditor memory) {
        return _agreements[id].auditor;
    }

    function checksLeft(uint256 id, address requester) external view returns (uint256 left, uint64 resetsAt) {
        CheckBudget storage b = _budget[id][requester];
        if (block.timestamp >= b.windowStart + CHECK_WINDOW) return (CHECKS_PER_HOUR, 0);
        return (CHECKS_PER_HOUR - b.used, uint64(b.windowStart + CHECK_WINDOW));
    }

    function pendingOf(uint256 id, address requester)
        external
        view
        returns (Check kind, uint64 requestedAt, uint64 publishedAt)
    {
        Pending storage p = _agreements[id].pending[requester];
        return (p.kind, p.requestedAt, p.publishedAt);
    }

    function pendingResult(uint256 id, address requester) external view returns (ebool) {
        return _agreements[id].pending[requester].result;
    }

    function liquidateFromOf(uint256 id) external view returns (uint64) {
        return _agreements[id].liquidateFrom;
    }

    function seizingOf(uint256 id) external view returns (uint64 requestedAt, ebool result) {
        Seizing storage s = _agreements[id].seizing;
        return (s.requestedAt, s.result);
    }

    function closingOf(uint256 id) external view returns (uint64 requestedAt, ebool result) {
        Closing storage c = _agreements[id].closing;
        return (c.requestedAt, c.result);
    }

    function dueAtOf(uint256 id) external view returns (uint64) {
        return _agreements[id].dueAt;
    }

    function feeOf(uint256 id) external view returns (euint64) {
        return _agreements[id].book.fee;
    }

    function termsHashOf(uint256 id) external view returns (bytes32) {
        return _termsHash(_agreements[id]);
    }

    function principalOf(uint256 id) external view returns (euint64) {
        return _agreements[id].book.principal;
    }

    function collateralOf(uint256 id) external view returns (euint64) {
        return _agreements[id].book.collateral;
    }

    function debtOf(uint256 id) external view returns (euint64) {
        return _agreements[id].book.debt;
    }

    function totalCapOf(uint256 id) external view returns (euint64) {
        return _get(id).book.totalCap;
    }

    function owedOf(address borrower, address debtToken) external view returns (euint128) {
        return _owed[borrower][debtToken];
    }

    function thresholdsOf(uint256 id) external view returns (euint64 initBps, euint64 callBps, euint64 liqBps) {
        Book storage b = _agreements[id].book;
        return (b.initBps, b.callBps, b.liqBps);
    }

    function _settleCall(Agreement storage a, uint64 seq, bool short) private {
        if (short) {
            _markShort(a, seq);
            if (a.status == Status.Active) {
                a.status = Status.MarginCall;
                a.cureDeadline = uint64(block.timestamp + a.terms.cureWindow);
            } else if (a.status == Status.MarginCall && block.timestamp >= a.cureDeadline) {
                a.status = Status.Liquidatable;
            }
            return;
        }
        if (seq < a.shortSeq) revert Superseded();
        if (seq > a.coveredSeq) a.coveredSeq = seq;
        a.status = Status.Active;
        a.cureDeadline = 0;
        a.liquidateFrom = 0;
    }

    function _settleLiquidation(Agreement storage a, uint64 seq, bool short) private {
        if (!short) return;
        _markShort(a, seq);
        a.status = Status.Liquidatable;
    }

    function _markShort(Agreement storage a, uint64 seq) private {
        if (seq < a.coveredSeq) revert Superseded();
        if (seq > a.shortSeq) a.shortSeq = seq;
    }

    function _returnFromLiquidatable(Agreement storage a, Seizing memory s) private {
        if (s.atCall) {
            a.coveredSeq = s.seq;
            a.cureDeadline = 0;
        }
        a.status = a.cureDeadline == 0 ? Status.Active : Status.MarginCall;
    }

    function _seize(Agreement storage a, Seizing memory s) private {
        delete a.closing;
        _clearChecks(a);
        _setOwed(a, FHE.sub(_owedBy(a), FHE.asEuint128(a.book.debt)));
        a.book.collateral = _share(a, FHE.asEuint64(0));
        a.book.debt = _share(a, FHE.asEuint64(0));
        a.status = Status.Liquidated;
        a.cureDeadline = 0;
        _push(a.terms.collateralToken, a.terms.lender, s.seize);
        _push(a.terms.collateralToken, a.terms.borrower, s.refund);
    }

    function _clearChecks(Agreement storage a) private {
        delete a.pending[a.terms.lender];
        delete a.pending[a.terms.borrower];
        delete a.seizing;
    }

    function _verify(ebool handle, bool result, bytes calldata decryptionProof) private {
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(handle);
        FHE.checkSignatures(handles, abi.encode(result), decryptionProof);
    }

    function _applyProposedAuditor(uint256 id, Agreement storage a) private {
        Auditor storage au = a.auditor;
        if (au.proposed == address(0)) return;
        if (au.proposedUntil <= block.timestamp) revert InvalidTerms();
        au.account = au.proposed;
        au.until = au.proposedUntil;
        au.proposed = address(0);
        au.proposedUntil = 0;

        Book storage b = a.book;
        FHE.allow(b.principal, au.account);
        FHE.allow(b.fee, au.account);
        FHE.allow(b.collateral, au.account);
        FHE.allow(b.debt, au.account);
        FHE.allow(b.initBps, au.account);
        FHE.allow(b.callBps, au.account);
        FHE.allow(b.liqBps, au.account);
        FHE.allow(b.totalCap, au.account);
        emit AuditorSet(id, au.account, au.until);
    }

    function _covers(Agreement storage a, euint64 collateral, euint64 debt, euint64 bps, uint256 price)
        private
        returns (ebool)
    {
        euint128 value = FHE.mul(FHE.asEuint128(collateral), uint128(price * BPS * a.terms.collateralScale));
        euint128 need =
            FHE.mul(FHE.mul(FHE.asEuint128(debt), uint128(DEBT_PRICE_SCALE * a.terms.debtScale)), FHE.asEuint128(bps));
        return FHE.ge(value, need);
    }

    function _shortAtCall(Agreement storage a) private returns (ebool) {
        if (a.dueAt != 0 && block.timestamp > a.dueAt) return FHE.gt(a.book.debt, uint64(0));
        return FHE.or(
            FHE.not(_covers(a, a.book.collateral, a.book.debt, a.book.callBps, _price(a))),
            _overCap(a)
        );
    }

    function _overCap(Agreement storage a) private returns (ebool) {
        return FHE.gt(_owedBy(a), FHE.asEuint128(a.book.totalCap));
    }

    function _shortAtLiquidation(Agreement storage a) private returns (ebool) {
        return FHE.not(_covers(a, a.book.collateral, a.book.debt, a.book.liqBps, _price(a)));
    }

    function _cureWindowOver(Agreement storage a) private view returns (bool) {
        return a.cureDeadline != 0 && block.timestamp >= a.cureDeadline;
    }

    function _owedBy(Agreement storage a) private returns (euint128 total) {
        total = _owed[a.terms.borrower][address(a.terms.debtToken)];
        if (!FHE.isInitialized(total)) total = FHE.asEuint128(0);
    }

    function _setOwed(Agreement storage a, euint128 total) private {
        FHE.allowThis(total);
        FHE.allow(total, a.terms.borrower);
        _owed[a.terms.borrower][address(a.terms.debtToken)] = total;
    }

    function _requestClose(uint256 id, Agreement storage a) private {
        if (msg.sender != a.terms.borrower) revert NotBorrower();
        if (!a.accepted) revert NotAccepted();
        _requireStatus(a, _bit(Status.Open) | _bit(Status.Active) | _bit(Status.MarginCall) | _bit(Status.Liquidatable));
        ebool repaid = FHE.eq(a.book.debt, FHE.asEuint64(0));
        FHE.allowThis(repaid);
        FHE.makePubliclyDecryptable(repaid);
        a.closing = Closing({requestedAt: uint64(block.timestamp), result: repaid});
        emit CheckRequested(id, Check.Close, FHE.toBytes32(repaid));
    }

    function _scales(address collateralToken, address debtToken) private view returns (uint64, uint64) {
        uint8 c = IERC7984(collateralToken).decimals();
        uint8 d = IERC7984(debtToken).decimals();
        uint8 gap = c > d ? c - d : d - c;
        if (gap > MAX_DECIMALS_GAP) revert InvalidTerms();
        return c > d ? (uint64(1), uint64(10 ** gap)) : (uint64(10 ** gap), uint64(1));
    }

    function _termsHash(Agreement storage a) private view returns (bytes32) {
        Book storage b = a.book;
        return keccak256(
            abi.encode(
                a.terms,
                b.principal,
                b.fee,
                b.initBps,
                b.callBps,
                b.liqBps,
                b.totalCap,
                a.auditor.proposed,
                a.auditor.proposedUntil
            )
        );
    }

    function _price(Agreement storage a) private view returns (uint256 price) {
        IPriceFeed feed = a.terms.priceFeed;
        (, int256 answer,, uint256 updatedAt,) = feed.latestRoundData();
        if (answer <= 0) revert InvalidPrice();
        if (updatedAt == 0 || block.timestamp > updatedAt + a.terms.maxPriceAge) revert StalePrice();
        uint8 decimals = feed.decimals();
        if (decimals == 8) price = uint256(answer);
        else if (decimals > 8) price = uint256(answer) / 10 ** (decimals - 8);
        else price = uint256(answer) * 10 ** (8 - decimals);
        if (price == 0 || price * BPS * a.terms.collateralScale > type(uint64).max) revert InvalidPrice();
    }

    function _push(IERC7984 token, address to, euint64 amount) private {
        FHE.allowTransient(amount, address(token));
        token.confidentialTransfer(to, amount);
    }

    function _own(IERC7984 token, euint64 amount) private view returns (euint64) {
        if (!FHE.isAllowed(amount, address(token))) revert ForeignAmount();
        return amount;
    }

    function _shareBit(Agreement storage a, ebool result) private {
        FHE.allowThis(result);
        FHE.allow(result, a.terms.lender);
        FHE.allow(result, a.terms.borrower);
        Auditor storage au = a.auditor;
        if (au.account != address(0) && block.timestamp <= au.until) FHE.allow(result, au.account);
    }

    function _beforeBookChange(uint256 id, Agreement storage a) private {
        _requireNoLiveSeize(a);
        if (a.seizing.requestedAt != 0) {
            delete a.seizing;
            emit CheckCancelled(id, Check.Seize);
        }
        if (a.closing.requestedAt != 0) {
            delete a.closing;
            emit CheckCancelled(id, Check.Close);
        }
    }

    function _share(Agreement storage a, euint64 value) private returns (euint64) {
        FHE.allowThis(value);
        FHE.allow(value, a.terms.lender);
        FHE.allow(value, a.terms.borrower);
        Auditor storage au = a.auditor;
        if (au.account != address(0) && block.timestamp <= au.until) FHE.allow(value, au.account);
        return value;
    }

    function _get(uint256 id) private view returns (Agreement storage a) {
        a = _agreements[id];
        if (a.status == Status.None) revert UnknownAgreement();
    }

    function _borrowerOnly(uint256 id) private view returns (Agreement storage a) {
        a = _get(id);
        if (msg.sender != a.terms.borrower) revert NotBorrower();
    }

    function _acceptedBorrowerOnly(uint256 id) private view returns (Agreement storage a) {
        a = _borrowerOnly(id);
        if (!a.accepted) revert NotAccepted();
    }

    function _bit(Status s) private pure returns (uint256) {
        return uint256(1) << uint8(s);
    }

    function _requireStatus(Agreement storage a, uint256 allowed) private view {
        if (allowed & _bit(a.status) == 0) revert WrongStatus();
    }

    function _requireNoLiveSeize(Agreement storage a) private view {
        uint64 requestedAt = a.seizing.requestedAt;
        if (requestedAt != 0 && block.timestamp <= requestedAt + REQUEST_TTL) revert CheckPending();
    }

    function _spendCheck(uint256 id) private {
        CheckBudget storage b = _budget[id][msg.sender];
        if (block.timestamp >= b.windowStart + CHECK_WINDOW) {
            b.windowStart = uint64(block.timestamp);
            b.used = 0;
        }
        if (b.used >= CHECKS_PER_HOUR) revert CheckLimit();
        b.used += 1;
    }
}
