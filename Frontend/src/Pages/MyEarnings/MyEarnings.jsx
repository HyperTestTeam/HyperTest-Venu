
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

function MyEarnings({ demoMode = false }) {
    const token = sessionStorage.getItem("zaylopeToken") || "";
    const email = sessionStorage.getItem("zaylopeEmail") || "";

    const [wallet, setWallet] = useState({
        balance: 0,
        transactions: [],
    });

    const [earnings, setEarnings] = useState(() => {
        const state = token && email ? earningsSessionStore.getEarningsState({ token, email }) : null;
        return state?.summary?.raw || EMPTY_EARNINGS;
    });

    const [withdrawals, setWithdrawals] = useState([]);

    const [amount, setAmount] = useState("");
    const [paymentMethod, setPaymentMethod] = useState("BANK");
    const [upiId, setUpiId] = useState("");

    const [loading, setLoading] = useState(() => {
        if (demoMode || !token) return false;
        const state = earningsSessionStore.getEarningsState({ token, email });
        return !state.hasLoaded;
    });
    const [refreshing, setRefreshing] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [withdrawalMessage, setWithdrawalMessage] = useState("");
    const [withdrawalError, setWithdrawalError] = useState("");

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
        if (!earningsSessionStore.getEarningsState({ token, email }).hasLoaded) {
            setLoading(true);
        }
        setRefreshing(true);
        setError("");

        try {
            const results = await Promise.allSettled([
                API.get("registrations/coupon-coins/"),
                earningsSessionStore.loadEarnings({ token, email, force }),
                API.get("registrations/withdrawals/"),
            ]);

            if (
                results.every((r) => r.status === "rejected" && r.reason?.code === "ECONNABORTED") &&
                attempt < 1
            ) {
                return fetchAllData(attempt + 1, { force });
            }

            // Coupon Coin Wallet
            if (results[0].status === "fulfilled") {
                const data = results[0].value.data;
                setWallet({
                    balance: data.balance ?? 0,
                    transactions: data.transactions ?? [],
                });
            } else {
                setError(
                    results[0].reason?.code === "ECONNABORTED"
                        ? "Request timed out. The server is waking up — please click Refresh."
                        : results[0].reason?.response?.data?.message ||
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
                setWithdrawals(data.withdrawals ?? []);
            }
        } catch {
            setError("Unable to load account details. Please try again.");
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

    // Format date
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

    // Format amount
    const formatAmount = (value) => {
        return Number(value || 0).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    };

    // Submit withdrawal request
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
            setWithdrawalError("Please enter your UPI ID.");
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

            setWithdrawalMessage(
                response.data.message ||
                "Your withdrawal request has been submitted successfully."
            );

            setAmount("");
            setUpiId("");

            await fetchAllData(0, { force: true });
        } catch (err) {
            console.error(
                "Withdrawal request error:",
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
                "Unable to submit withdrawal request. Please try again."
            );
        } finally {
            setSubmitting(false);
        }
    };

    // Withdrawal status styling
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
                    {refreshing ? (
                        <span className="z-btn-loading">
                            <span className="z-inline-spinner z-inline-spinner-dark" aria-hidden="true" />
                            Refreshing...
                        </span>
                    ) : (
                        "Refresh"
                    )}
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
                            {loading ? (
                                <span
                                    className="z-earnings-skeleton-value"
                                    aria-label="Loading balance"
                                />
                            ) : (
                                formatAmount(wallet.balance)
                            )}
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
                    <div className="z-overview-card">
                        <div className="z-overview-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24">
                                <path d="M3 17l6-6 4 4 8-8" />
                                <path d="M17 7h4v4" />
                            </svg>
                        </div>
                        <div className="z-overview-meta">
                            <span>Total Earnings</span>
                            <strong>
                            ₹{formatAmount(earnings.total_earnings)}
                        </strong>
                        </div>
                    </div>

                    <div className="z-overview-card">
                        <div className="z-overview-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24">
                                <rect x="2" y="6" width="20" height="12" rx="2" />
                                <circle cx="12" cy="12" r="2.5" />
                            </svg>
                        </div>
                        <div className="z-overview-meta">
                            <span>Available Balance</span>
                            <strong>
                            ₹{formatAmount(
                                earnings.available_balance
                            )}</strong>
                        </div>
                    </div>

                    <div className="z-overview-card">
                        <div className="z-overview-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24">
                                <circle cx="12" cy="12" r="9" />
                                <path d="M12 7v5l3 2" />
                            </svg>
                        </div>
                        <div className="z-overview-meta">
                            <span>Pending Earnings</span>
                           <strong>
                            ₹{formatAmount(earnings.pending_withdrawal)}</strong>
                        </div>
                    </div>

                    <div className="z-overview-card">
                        <div className="z-overview-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24">
                                <path d="M12 19V5" />
                                <path d="M6 11l6-6 6 6" />
                                <path d="M4 21h16" />
                            </svg>
                        </div>
                        <div className="z-overview-meta">
                            <span>Withdrawn</span>
                             <strong>
                            ₹{formatAmount(earnings.withdrawn_balance)}
                        </strong>
                        </div>
                    </div>
            

                </div>

                <p className="z-earnings-note">
                    Your available balance can be used to submit a withdrawal request.
                </p>
            </section>

            {/* Withdrawal Form */}
            <section className="z-earnings-section">
                <h3>Withdraw Earnings</h3>

                <p>
                    Available balance:{" "}
                    <strong>
                        ₹{formatAmount(
                            earnings.available_balance
                        )}
                    </strong>
                </p>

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
                        className="z-earnings-refresh"
                        disabled={
                            submitting ||
                            loading ||
                            Number(earnings.available_balance) <= 0
                        }
                    >
                        {submitting
                            ? "Submitting..."
                            : "Request Withdrawal"}
                    </button>
                </form>

                <p className="z-earnings-note">
                    Withdrawal requests are submitted for processing.
                    This feature does not transfer money automatically.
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
                </div>

                {loading ? (
                    <div className="z-earnings-loading" role="status" aria-live="polite">
                        <div className="z-earnings-loader-row">
                            <span className="z-earnings-spinner" aria-hidden="true" />
                            <span>Loading transaction history...</span>
                        </div>
                        <div className="z-earnings-skeleton-list" aria-hidden="true">
                            <div className="z-earnings-skeleton-row" />
                            <div className="z-earnings-skeleton-row" />
                            <div className="z-earnings-skeleton-row" />
                        </div>
                    </div>
                ) : error ? (
                    <div className="z-earnings-error">
                        {error}
                    </div>
                ) : wallet.transactions.length === 0 ? (
                    <div className="z-earnings-message">
                        No Coupon Coin transactions found.
                    </div>
                ) : (
                    <div className="z-coin-table-wrapper">
                        <table className="z-coin-table">
                            <thead>
                                <tr>
                                    <th>Transaction</th>
                                    <th>Date</th>
                                    <th>Coins</th>
                                    <th>Balance After</th>
                                </tr>
                            </thead>

                            <tbody>
                                {wallet.transactions.map((item) => {
                                    const isCredit =
                                        item.type === "CREDIT";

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
                                                {formatDate(
                                                    item.created_at
                                                )}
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
                                                    {formatAmount(
                                                        item.amount
                                                    )}
                                                </span>
                                            </td>

                                            <td>
                                                {formatAmount(
                                                    item.balance_after
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {/* Withdrawal History */}
            <section className="z-earnings-section">
                <div className="z-coin-history-heading">
                    <div>
                        <h3>Withdrawal History</h3>
                        <p>
                            Track your withdrawal requests and their status.
                        </p>
                    </div>
                </div>

                {loading ? (
                    <div className="z-earnings-message">
                        Loading withdrawal history...
                    </div>
                ) : withdrawals.length === 0 ? (
                    <div className="z-earnings-message">
                        No withdrawal requests found.
                    </div>
                ) : (
                    <div className="z-coin-table-wrapper">
                        <table className="z-coin-table">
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
                                {withdrawals.map((item) => (
                                    <tr key={item.id}>
                                        <td>#{item.id}</td>

                                        <td>
                                            {formatDate(
                                                item.created_at
                                            )}
                                        </td>

                                        <td>
                                            {item.payment_method === "BANK"
                                                ? "Bank Account"
                                                : "UPI"}
                                        </td>

                                        <td>
                                            ₹{formatAmount(item.amount)}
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
                )}
            </section>

        </div>
    );
}

export default MyEarnings;
