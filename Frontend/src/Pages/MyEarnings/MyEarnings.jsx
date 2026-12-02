
import { useEffect, useState } from "react";
import API from "../../Services/api";
import "./MyEarnings.css";

function MyEarnings() {
    const [wallet, setWallet] = useState({
        balance: 0,
        transactions: [],
    });

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        fetchCouponCoins();
    }, []);

    const fetchCouponCoins = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await API.get(
                "registrations/coupon-coins/"
            );

            setWallet({
                balance: response.data.balance ?? 0,
                transactions: response.data.transactions ?? [],
            });
        } catch (err) {
            console.error("Coupon Coin API error:", err);

            setError(
                err.response?.data?.message ||
                "Unable to load Coupon Coin details. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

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

    const formatAmount = (amount) => {
        return Number(amount || 0).toLocaleString("en-IN");
    };

    return (
        <div className="z-my-earnings">

            <div className="z-earnings-heading">
                <div>
                    <h2>My Earnings</h2>
                    <p>
                        Track your affiliate earnings and Coupon Coins.
                    </p>
                </div>

                <button
                    className="z-earnings-refresh"
                    onClick={fetchCouponCoins}
                    disabled={loading}
                >
                    {loading ? (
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
                    <div className="z-earnings-card-icon">₹</div>

                    <div>
                        <p>Affiliate Earnings</p>
                        <h3>₹0.00</h3>
                        <span>Cash earnings</span>
                    </div>
                </div>

                <div className="z-earnings-card z-coupon-card">
                    <div className="z-earnings-card-icon">🪙</div>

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

                        <span>Available for shopping in ZayloPe Store</span>
                    </div>
                </div>

            </div>

            {/* Affiliate Earnings Overview */}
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
                            <strong>₹0.00</strong>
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
                            <strong>₹0.00</strong>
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
                            <strong>₹0.00</strong>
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
                            <strong>₹0.00</strong>
                        </div>
                    </div>
                </div>

                <p className="z-earnings-note">
                    Affiliate earnings and withdrawal tracking will be
                    connected when that feature is implemented.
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
                                                {formatAmount(item.balance_after)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

        </div>
    );
}

export default MyEarnings;
