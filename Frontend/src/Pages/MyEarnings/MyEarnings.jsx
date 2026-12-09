
import { useCallback, useEffect, useState } from "react";
import API from "../../Services/api";
import { earningsSessionStore } from "../Dashboard/services/earningsSessionStore";
import "./MyEarnings.css";

const EMPTY_EARNINGS = {
    total_earnings: 0,
    available_balance: 0,
    pending_withdrawal: 0,
    withdrawn_balance: 0,
};

const WALLET_CACHE_KEY = "zaylopeEarningsWalletCache";

function readWalletCache(email) {
    try {
        const raw = sessionStorage.getItem(WALLET_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return !email || parsed.email === email ? parsed : null;
    } catch {
        return null;
    }
}

function writeWalletCache(email, patch) {
    try {
        const prev = readWalletCache(email) || {};
        sessionStorage.setItem(
            WALLET_CACHE_KEY,
            JSON.stringify({ ...prev, ...patch, email: email || "" })
        );
    } catch {
        // Ignore storage errors
    }
}

const PAGE_SIZE_OPTIONS = [5, 10, 20];

function TablePagination({
    totalItems,
    page,
    pageSize,
    onPageChange,
    onPageSizeChange,
    label,
}) {
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const startItem = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
    const endItem = Math.min(totalItems, safePage * pageSize);

    return (
        <div className="z-table-pagination" role="navigation" aria-label={label}>
            <div className="z-pagination-info">
                <span>
                    Showing <strong>{startItem}–{endItem}</strong> of <strong>{totalItems}</strong>
                </span>
                <label className="z-page-size-label">
                    <span>Rows:</span>
                    <select
                        value={pageSize}
                        onChange={(e) => {
                            onPageSizeChange(Number(e.target.value));
                            onPageChange(1);
                        }}
                        aria-label={`${label} rows per page`}
                    >
                        {PAGE_SIZE_OPTIONS.map((size) => (
                            <option key={size} value={size}>
                                {size}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            <div className="z-pagination-controls">
                <button
                    type="button"
                    className="z-page-btn"
                    onClick={() => onPageChange(safePage - 1)}
                    disabled={safePage <= 1}
                >
                    Prev
                </button>
                {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((num) => (
                    <button
                        key={num}
                        type="button"
                        className={`z-page-btn${num === safePage ? " active" : ""}`}
                        onClick={() => onPageChange(num)}
                        aria-current={num === safePage ? "page" : undefined}
                    >
                        {num}
                    </button>
                ))}
                <button
                    type="button"
                    className="z-page-btn"
                    onClick={() => onPageChange(safePage + 1)}
                    disabled={safePage >= totalPages}
                >
                    Next
                </button>
            </div>
        </div>
    );
}

function MyEarnings({ demoMode = false }) {
    const storage = typeof sessionStorage !== "undefined" ? sessionStorage : null;
    const token = storage?.getItem("zaylopeToken") || "";
    const email = storage?.getItem("zaylopeEmail") || "";
    const cachedWallet = readWalletCache(email);

    const [wallet, setWallet] = useState(() => cachedWallet?.wallet || {
        balance: 0,
        transactions: [],
    });

    const [earnings, setEarnings] = useState(() => {
        const state = token && email ? earningsSessionStore.getEarningsState({ token, email }) : null;
        return state?.summary?.raw || EMPTY_EARNINGS;
    });

    const [withdrawals, setWithdrawals] = useState(() => cachedWallet?.withdrawals || []);

    const [amount, setAmount] = useState("");
    const [paymentMethod, setPaymentMethod] = useState("BANK");
    const [upiId, setUpiId] = useState("");

    const [loading, setLoading] = useState(() => {
        if (demoMode || !token) return false;
        if (cachedWallet?.wallet) return false;
        const state = earningsSessionStore.getEarningsState({ token, email });
        return !state.hasLoaded;
    });
    const [refreshing, setRefreshing] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [withdrawalMessage, setWithdrawalMessage] = useState("");
    const [withdrawalError, setWithdrawalError] = useState("");
    const [coinPage, setCoinPage] = useState(1);
    const [coinPageSize, setCoinPageSize] = useState(5);
    const [withdrawalPage, setWithdrawalPage] = useState(1);
    const [withdrawalPageSize, setWithdrawalPageSize] = useState(5);

    useEffect(() => {
        if (demoMode || !token) return undefined;
        return earningsSessionStore.subscribe(() => {
            const latest = earningsSessionStore.getEarningsState({ token, email });
            if (latest?.summary?.raw) {
                setEarnings(latest.summary.raw);
            }
        });
    }, [demoMode, token, email]);

    // Fetch Coupon Coins, affiliate earnings (via shared store) and withdrawals
    const fetchAllData = useCallback(async (attempt = 0, { force = false } = {}) => {
        const hasCache = Boolean(readWalletCache(email)?.wallet) ||
            earningsSessionStore.getEarningsState({ token, email }).hasLoaded;
        if (!hasCache) {
            setLoading(true);
        }
        setRefreshing(true);
        setError("");

        try {
            const results = await Promise.allSettled([
                API.get("registrations/coupon-coins/", { timeout: 15000 }),
                earningsSessionStore.loadEarnings({ token, email, force }),
                API.get("registrations/withdrawals/", { timeout: 15000 }),
            ]);

            if (
                !hasCache &&
                results.every((r) => r.status === "rejected" && r.reason?.code === "ECONNABORTED") &&
                attempt < 1
            ) {
                return fetchAllData(attempt + 1, { force });
            }

            // Coupon Coin Wallet
            if (results[0].status === "fulfilled") {
                const data = results[0].value.data;
                const nextWallet = {
                    balance: data.balance ?? 0,
                    transactions: data.transactions ?? [],
                };
                setWallet(nextWallet);
                writeWalletCache(email, { wallet: nextWallet });
            } else if (!readWalletCache(email)?.wallet) {
                setError(
                    results[0].reason?.response?.data?.message ||
                    "Unable to load Coupon Coin details."
                );
            }

            // Affiliate Earnings Wallet (shared session store)
            if (results[1].status === "fulfilled" && results[1].value?.raw) {
                setEarnings(results[1].value.raw);
            }

            // Withdrawal History
            if (results[2].status === "fulfilled") {
                const data = results[2].value.data;
                const nextWithdrawals = data.withdrawals ?? [];
                setWithdrawals(nextWithdrawals);
                writeWalletCache(email, { withdrawals: nextWithdrawals });
            }
        } catch {
            if (!readWalletCache(email)?.wallet) {
                setError("Unable to load account details. Please try again.");
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [token, email]);

    useEffect(() => {
        if (demoMode || !token) return undefined;
        const timer = Promise.resolve().then(() => fetchAllData(0));
        return () => void timer;
    }, [demoMode, token, fetchAllData]);

    // ==========================================
    // FORMAT DATE
    // ==========================================

    const formatDate = (date) => {
        if (!date) return "—";

        return new Date(date).toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    // ==========================================
    // FORMAT AMOUNT
    // ==========================================

    const formatAmount = (value) => {
        return Number(value || 0).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    };

    // ==========================================
    // HANDLE WITHDRAWAL
    // ==========================================

    const handleWithdrawal = async (e) => {
        e.preventDefault();

        setWithdrawalMessage("");
        setWithdrawalError("");

        const withdrawalAmount = Number(amount);

        if (
            !amount ||
            !Number.isFinite(withdrawalAmount) ||
            withdrawalAmount <= 0
        ) {
            setWithdrawalError(
                "Please enter a valid withdrawal amount."
            );
            return;
        }

        if (
            withdrawalAmount >
            Number(earnings.available_balance)
        ) {
            setWithdrawalError(
                "Insufficient available balance."
            );
            return;
        }

        if (
            paymentMethod === "UPI" &&
            !upiId.trim()
        ) {
            setWithdrawalError(
                "Please enter your UPI ID."
            );
            return;
        }

        try {
            setSubmitting(true);

            const response = await API.post(
                "registrations/withdrawals/",
                {
                    amount: withdrawalAmount.toFixed(2),
                    payment_method: paymentMethod,
                    upi_id:
                        paymentMethod === "UPI"
                            ? upiId.trim()
                            : "",
                }
            );

            const data = response.data;
            const withdrawalStatus =
                data.withdrawal?.status;

            if (withdrawalStatus === "SUCCESS") {
                setWithdrawalMessage(
                    "Withdrawal completed successfully in test mode. No real money was transferred."
                );
            } else if (withdrawalStatus === "FAILED") {
                setWithdrawalError(
                    data.message ||
                    "Test withdrawal failed. The amount has been returned to your available balance."
                );
            } else {
                setWithdrawalMessage(
                    data.message ||
                    "Withdrawal processed."
                );
            }

            setAmount("");
            setUpiId("");

            await fetchAllData(0, { force: true });
        } catch (err) {
            console.error(
                "Withdrawal processing error:",
                err.response?.data || err
            );

            const data = err.response?.data;

            setWithdrawalError(
                data?.message ||
                data?.error ||
                (
                    typeof data === "object"
                        ? Object.values(data || {})
                            .flat()
                            .join(" ")
                        : ""
                ) ||
                "Unable to process withdrawal. Please try again."
            );

        } finally {
            setSubmitting(false);
        }
    };

    // ==========================================
    // WITHDRAWAL STATUS STYLING
    // ==========================================

    const getStatusClass = (status) => {
        switch (status) {
            case "SUCCESS":
                return "z-withdrawal-success";

            case "FAILED":
            case "REJECTED":
                return "z-withdrawal-failed";

            case "PENDING":
            case "APPROVED":
            case "PROCESSING":
                return "z-withdrawal-pending";

            default:
                return "";
        }
    };

    // ==========================================
    // UI
    // ==========================================

    return (
        <div className="z-my-earnings">

            {/* Heading */}
            <div className="z-earnings-heading">
                <div>
                    <h2>My Earnings</h2>
                    <p>
                        Track your affiliate earnings and Coupon Coins here.
                    </p>
                </div>

                <button
                    className="z-earnings-refresh"
                    onClick={() => fetchAllData(0, { force: true })}
                    disabled={refreshing}
                >
                    {loading ? "Refreshing..." : "Refresh"}
                </button>
            </div>

            {/* Earnings Cards */}
            <div className="z-earnings-cards">

                <div className="z-earnings-card">
                    <div className="z-earnings-card-icon">
                        ₹
                    </div>

                    <div>
                        <p>Affiliate Earnings</p>

                        <h3>
                            {loading
                                ? "Loading..."
                                : `₹${formatAmount(
                                    earnings.total_earnings
                                )}`}
                        </h3>

                        <span>Cash earnings</span>
                    </div>
                </div>

                <div className="z-earnings-card z-coupon-card">
                    <div className="z-earnings-card-icon">
                        🪙
                    </div>

                    <div>
                        <p>Coupon Coin Balance</p>

                        <h3>
                            {loading
                                ? "Loading..."
                                : formatAmount(wallet.balance)}
                        </h3>

                        <span>
                            Available for shopping in ZayloPe Store
                        </span>
                    </div>
                </div>

            </div>

            {/* Earnings Overview */}
            <section className="z-earnings-section">
                <h3>Earnings Overview</h3>

                <div className="z-earnings-overview">

                    <div>
                        <span>Total Earnings</span>
                        <strong>
                            ₹{formatAmount(
                                earnings.total_earnings
                            )}
                        </strong>
                    </div>

                    <div>
                        <span>Available Balance</span>
                        <strong>
                            ₹{formatAmount(
                                earnings.available_balance
                            )}
                        </strong>
                    </div>

                    <div>
                        <span>Pending Withdrawal</span>
                        <strong>
                            ₹{formatAmount(
                                earnings.pending_withdrawal
                            )}
                        </strong>
                    </div>

                    <div>
                        <span>Withdrawn</span>
                        <strong>
                            ₹{formatAmount(
                                earnings.withdrawn_balance
                            )}
                        </strong>
                    </div>

                </div>

                <p className="z-earnings-note">
                    Your available balance can be used to withdraw earnings.
                </p>
            </section>

            {/* Withdrawal Form */}
            <section className="z-earnings-section z-withdraw-section">
                <div className="z-withdraw-header">
                    <div>
                        <h3>Withdraw Earnings</h3>
                        <p className="z-withdraw-sub">
                            Available balance:{" "}
                            <strong>
                                ₹{formatAmount(earnings.available_balance)}
                            </strong>
                        </p>
                    </div>
                    {Number(earnings.available_balance) > 0 && (
                        <div className="z-quick-amounts" role="group" aria-label="Quick withdrawal amounts">
                            {[0.25, 0.5, 1].map((ratio) => {
                                const val = (Number(earnings.available_balance) * ratio).toFixed(2);
                                return (
                                    <button
                                        key={ratio}
                                        type="button"
                                        className="z-quick-chip"
                                        onClick={() => setAmount(val)}
                                        disabled={submitting}
                                    >
                                        {ratio === 1 ? "Max" : `${ratio * 100}%`}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                <form
                    className="z-withdrawal-form"
                    onSubmit={handleWithdrawal}
                >

                    <div>
                        <label htmlFor="withdrawalAmount">
                            Withdrawal Amount (₹)
                        </label>

                        <input
                            id="withdrawalAmount"
                            type="number"
                            min="0.01"
                            step="0.01"
                            max={earnings.available_balance}
                            placeholder="Enter amount"
                            value={amount}
                            onChange={(e) =>
                                setAmount(e.target.value)
                            }
                            disabled={submitting}
                            required
                        />
                    </div>

                    <div>
                        <label htmlFor="paymentMethod">
                            Withdrawal Method
                        </label>

                        <select
                            id="paymentMethod"
                            value={paymentMethod}
                            onChange={(e) =>
                                setPaymentMethod(e.target.value)
                            }
                            disabled={submitting}
                        >
                            <option value="BANK">
                                Bank Account
                            </option>

                            <option value="UPI">
                                UPI
                            </option>
                        </select>
                    </div>

                    {paymentMethod === "UPI" && (
                        <div>
                            <label htmlFor="upiId">
                                UPI ID
                            </label>

                            <input
                                id="upiId"
                                type="text"
                                placeholder="example@upi"
                                value={upiId}
                                onChange={(e) =>
                                    setUpiId(e.target.value)
                                }
                                disabled={submitting}
                                required
                            />
                        </div>
                    )}

                    {withdrawalError && (
                        <div className="z-earnings-error">
                            {withdrawalError}
                        </div>
                    )}

                    {withdrawalMessage && (
                        <div className="z-earnings-message">
                            {withdrawalMessage}
                        </div>
                    )}

                    <button
                        type="submit"
                        className="z-withdraw-submit"
                        disabled={
                            submitting ||
                            loading ||
                            Number(earnings.available_balance) <= 0
                        }
                    >
                        {submitting
                            ? "Processing..."
                            : "Withdraw"}
                    </button>

                </form>

                <p className="z-earnings-note">
                    Test mode: withdrawals are simulated.
                    No real money is transferred.
                </p>
            </section>

            {/* Coupon Coin History */}
            <section className="z-earnings-section">
                <div className="z-coin-history-heading">
                    <div>
                        <h3>Coupon Coin History</h3>
                        <p>
                            View your Coupon Coin credits and deductions.
                        </p>
                    </div>
                    <span className="z-table-count-pill">
                        {wallet.transactions.length} {wallet.transactions.length === 1 ? "record" : "records"}
                    </span>
                </div>

                {loading ? (
                    <div className="z-earnings-message">
                        Loading transaction history...
                    </div>
                ) : error ? (
                    <div className="z-earnings-error">
                        {error}
                    </div>
                ) : wallet.transactions.length === 0 ? (
                    <div className="z-earnings-message">
                        No Coupon Coin transactions found.
                    </div>
                ) : (() => {
                    const totalCoins = wallet.transactions.length;
                    const safeCoinPage = Math.min(coinPage, Math.max(1, Math.ceil(totalCoins / coinPageSize)));
                    const coinSlice = wallet.transactions.slice(
                        (safeCoinPage - 1) * coinPageSize,
                        safeCoinPage * coinPageSize
                    );
                    return (
                        <>
                            <div className="z-coin-table-wrapper">
                                <table className="z-coin-table z-structured-table">
                                    <thead>
                                        <tr>
                                            <th>Transaction</th>
                                            <th>Date</th>
                                            <th>Coins</th>
                                            <th>Balance After</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {coinSlice.map((item) => {
                                            const isCredit = item.type === "CREDIT";
                                            return (
                                                <tr key={item.id}>
                                                    <td>
                                                        <div className="z-coin-transaction">
                                                            <strong>
                                                                {isCredit
                                                                    ? "Coin Credit"
                                                                    : "Coin Deduction"}
                                                            </strong>

                                                            <span>
                                                                {item.description}
                                                            </span>
                                                        </div>
                                                    </td>

                                                    <td>
                                                        {formatDate(item.created_at)}
                                                    </td>

                                                    <td>
                                                        <span
                                                            className={
                                                                isCredit
                                                                    ? "z-coin-credit"
                                                                    : "z-coin-debit"
                                                            }
                                                        >
                                                            {isCredit ? "+" : "-"}
                                                            {formatAmount(item.amount)}
                                                        </span>
                                                    </td>

                                                    <td>
                                                        <strong>{formatAmount(item.balance_after)}</strong>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            <TablePagination
                                totalItems={totalCoins}
                                page={safeCoinPage}
                                pageSize={coinPageSize}
                                onPageChange={setCoinPage}
                                onPageSizeChange={setCoinPageSize}
                                label="Coupon Coin History pagination"
                            />
                        </>
                    );
                })()}
            </section>

            {/* Withdrawal History */}
            <section className="z-earnings-section">
                <div className="z-coin-history-heading">
                    <div>
                        <h3>Withdrawal History</h3>
                        <p>
                            Track your withdrawals and their status.
                        </p>
                    </div>
                    <span className="z-table-count-pill">
                        {withdrawals.length} {withdrawals.length === 1 ? "request" : "requests"}
                    </span>
                </div>

                {loading ? (
                    <div className="z-earnings-message">
                        Loading withdrawal history...
                    </div>
                ) : withdrawals.length === 0 ? (
                    <div className="z-earnings-message">
                        No withdrawal requests found.
                    </div>
                ) : (() => {
                    const totalWithdrawals = withdrawals.length;
                    const safeWithdrawalPage = Math.min(
                        withdrawalPage,
                        Math.max(1, Math.ceil(totalWithdrawals / withdrawalPageSize))
                    );
                    const withdrawalSlice = withdrawals.slice(
                        (safeWithdrawalPage - 1) * withdrawalPageSize,
                        safeWithdrawalPage * withdrawalPageSize
                    );
                    return (
                        <>
                            <div className="z-coin-table-wrapper">
                                <table className="z-coin-table z-structured-table">
                                    <thead>
                                        <tr>
                                            <th>Request ID</th>
                                            <th>Date</th>
                                            <th>Method</th>
                                            <th>Amount</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {withdrawalSlice.map((item) => (
                                            <tr key={item.id}>
                                                <td><strong>#{item.id}</strong></td>

                                                <td>
                                                    {formatDate(item.created_at)}
                                                </td>

                                                <td>
                                                    <span className="z-method-pill">
                                                        {item.payment_method === "BANK"
                                                            ? "Bank Account"
                                                            : "UPI"}
                                                    </span>
                                                </td>

                                                <td>
                                                    <strong>₹{formatAmount(item.amount)}</strong>
                                                </td>

                                                <td>
                                                    <span
                                                        className={getStatusClass(
                                                            item.status
                                                        )}
                                                    >
                                                        {item.status}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <TablePagination
                                totalItems={totalWithdrawals}
                                page={safeWithdrawalPage}
                                pageSize={withdrawalPageSize}
                                onPageChange={setWithdrawalPage}
                                onPageSizeChange={setWithdrawalPageSize}
                                label="Withdrawal History pagination"
                            />
                        </>
                    );
                })()}
            </section>

        </div>
    );
}

export default MyEarnings;
