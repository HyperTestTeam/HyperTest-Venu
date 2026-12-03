
import { useEffect, useState } from "react";
import API from "../../Services/api";
import "./MyEarnings.css";

function MyEarnings({ demoMode = false }) {
    const cachedEarnings = (() => {
        try {
            const raw = sessionStorage.getItem("zaylopeEarningsCache");
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            const currentEmail = sessionStorage.getItem("zaylopeEmail") || "";
            return !currentEmail || parsed.email === currentEmail ? parsed : null;
        } catch {
            return null;
        }
    })();

    const [wallet, setWallet] = useState(() => cachedEarnings?.wallet || {
        balance: 0,
        transactions: [],
    });

    const [earnings, setEarnings] = useState(() => cachedEarnings?.earnings || {
        total_earnings: 0,
        available_balance: 0,
        pending_withdrawal: 0,
        withdrawn_balance: 0,
    });

    const [withdrawals, setWithdrawals] = useState(() => cachedEarnings?.withdrawals || []);

    const [amount, setAmount] = useState("");
    const [paymentMethod, setPaymentMethod] = useState("BANK");
    const [upiId, setUpiId] = useState("");

    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [withdrawalMessage, setWithdrawalMessage] = useState("");
    const [withdrawalError, setWithdrawalError] = useState("");

    useEffect(() => {
        if (demoMode || !sessionStorage.getItem("zaylopeToken")) {
            setLoading(false);
            return;
        }
        fetchAllData();
    }, [demoMode]);

    // Fetch Coupon Coins, affiliate earnings and withdrawals
    const fetchAllData = async (attempt = 0) => {
        if (!cachedEarnings) {
            setLoading(true);
        }
        setRefreshing(true);
        setError("");

        try {
            const results = await Promise.allSettled([
                API.get("registrations/coupon-coins/"),
                API.get("registrations/earnings/"),
                API.get("registrations/withdrawals/"),
            ]);

            if (
                results.every((r) => r.status === "rejected" && r.reason?.code === "ECONNABORTED") &&
                attempt < 1
            ) {
                return fetchAllData(attempt + 1);
            }

            // Coupon Coin Wallet
            if (results[0].status === "fulfilled") {
                const data = results[0].value.data;

                console.log("COUPON COINS API RESPONSE:", data);

                setWallet({
                    balance: data.balance ?? 0,
                    transactions: data.transactions ?? [],
                });
            } else {
                console.error(
                    "Coupon Coins API error:",
                    results[0].reason?.response?.data ||
                    results[0].reason
                );

                setError(
                    results[0].reason?.code === "ECONNABORTED"
                        ? "Request timed out. The server is waking up — please click Refresh."
                        : results[0].reason?.response?.data?.message ||
                          "Unable to load Coupon Coin details."
                );
            }

            // Affiliate Earnings Wallet
            if (results[1].status === "fulfilled") {
                const data = results[1].value.data;

                console.log(
                    "AFFILIATE EARNINGS API RESPONSE:",
                    data
                );

                setEarnings({
                    total_earnings: data.total_earnings ?? 0,
                    available_balance: data.available_balance ?? 0,
                    pending_withdrawal: data.pending_withdrawal ?? 0,
                    withdrawn_balance: data.withdrawn_balance ?? 0,
                });
            } else {
                console.error(
                    "AFFILIATE EARNINGS API ERROR:",
                    results[1].reason?.response?.data ||
                    results[1].reason
                );
            }

            // Withdrawal History
            if (results[2].status === "fulfilled") {
                const data = results[2].value.data;

                console.log("WITHDRAWAL API RESPONSE:", data);

                setWithdrawals(data.withdrawals ?? []);
            } else {
                console.error(
                    "WITHDRAWAL API ERROR:",
                    results[2].reason?.response?.data ||
                    results[2].reason
                );
            }

            try {
                sessionStorage.setItem("zaylopeEarningsCache", JSON.stringify({
                    email: sessionStorage.getItem("zaylopeEmail") || "",
                    wallet: results[0].status === "fulfilled"
                        ? { balance: results[0].value.data.balance ?? 0, transactions: results[0].value.data.transactions ?? [] }
                        : wallet,
                    earnings: results[1].status === "fulfilled"
                        ? {
                            total_earnings: results[1].value.data.total_earnings ?? 0,
                            available_balance: results[1].value.data.available_balance ?? 0,
                            pending_withdrawal: results[1].value.data.pending_withdrawal ?? 0,
                            withdrawn_balance: results[1].value.data.withdrawn_balance ?? 0,
                        }
                        : earnings,
                    withdrawals: results[2].status === "fulfilled"
                        ? (results[2].value.data.withdrawals ?? [])
                        : withdrawals,
                }));
            } catch {
                // ignore storage quota errors
            }
        } catch (err) {
            console.error("My Earnings API error:", err);

            setError(
                "Unable to load account details. Please try again."
            );
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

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

            await fetchAllData();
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
                    onClick={() => fetchAllData(0)}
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
