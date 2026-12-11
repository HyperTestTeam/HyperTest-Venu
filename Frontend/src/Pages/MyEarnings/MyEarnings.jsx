
import { useEffect, useState } from "react";
import API from "../../Services/api";
import "./MyEarnings.css";

function MyEarnings() {
    const [wallet, setWallet] = useState({
        balance: 0,
        transactions: [],
    });

    const [earnings, setEarnings] = useState({
        total_earnings: 0,
        available_balance: 0,
        pending_withdrawal: 0,
        withdrawn_balance: 0,
    });

    const [withdrawals, setWithdrawals] = useState([]);

    // Coupon states
    const [coupons, setCoupons] = useState([]);
    const [couponGenerating, setCouponGenerating] = useState(false);
    const [couponError, setCouponError] = useState("");
    const [couponMessage, setCouponMessage] = useState("");
    const [copiedCoupon, setCopiedCoupon] = useState("");

    const [amount, setAmount] = useState("");
    const [paymentMethod, setPaymentMethod] = useState("BANK");
    const [upiId, setUpiId] = useState("");

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [withdrawalMessage, setWithdrawalMessage] = useState("");
    const [withdrawalError, setWithdrawalError] = useState("");

    useEffect(() => {
        fetchAllData();
    }, []);

    // ==========================================
    // FETCH ALL DATA
    // ==========================================

    const fetchAllData = async () => {
        setLoading(true);
        setError("");

        try {
            const results = await Promise.allSettled([
                API.get("registrations/coupon-coins/"),
                API.get("registrations/earnings/"),
                API.get("registrations/withdrawals/"),
                API.get("registrations/coupons/"),
            ]);

            // Coupon Coin Wallet
            if (results[0].status === "fulfilled") {
                const data = results[0].value.data;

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
                    results[0].reason?.response?.data?.message ||
                    "Unable to load Coupon Coin details."
                );
            }

            // Affiliate Earnings Wallet
            if (results[1].status === "fulfilled") {
                const data = results[1].value.data;

                setEarnings({
                    total_earnings: data.total_earnings ?? 0,
                    available_balance: data.available_balance ?? 0,
                    pending_withdrawal: data.pending_withdrawal ?? 0,
                    withdrawn_balance: data.withdrawn_balance ?? 0,
                });
            } else {
                console.error(
                    "Affiliate Earnings API error:",
                    results[1].reason?.response?.data ||
                    results[1].reason
                );
            }

            // Withdrawal History
            if (results[2].status === "fulfilled") {
                const data = results[2].value.data;

                setWithdrawals(data.withdrawals ?? []);
            } else {
                console.error(
                    "Withdrawal API error:",
                    results[2].reason?.response?.data ||
                    results[2].reason
                );
            }

            // Generated Coupon History
            if (results[3].status === "fulfilled") {
                const data = results[3].value.data;

                setCoupons(data.coupons ?? []);
            } else {
                console.error(
                    "Generated Coupons API error:",
                    results[3].reason?.response?.data ||
                    results[3].reason
                );
            }

        } catch (err) {
            console.error("My Earnings API error:", err);

            setError(
                "Unable to load account details. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    // ==========================================
    // GENERATE COUPON
    // ==========================================

    const handleGenerateCoupon = async () => {
        setCouponError("");
        setCouponMessage("");
        setCopiedCoupon("");

        try {
            setCouponGenerating(true);

            const response = await API.post(
                "registrations/coupons/generate/",
                {}
            );

            const data = response.data;

            if (!data.success || !data.coupon?.coupon_code) {
                throw new Error(
                    data.message || "Unable to generate coupon."
                );
            }

            const newCoupon = data.coupon;

            // Display the newly generated coupon immediately.
            // The backend permanently stores every generated coupon.
            setCoupons((previousCoupons) => [
                newCoupon,
                ...previousCoupons.filter(
                    (coupon) => coupon.id !== newCoupon.id
                ),
            ]);

            setCouponMessage(
                data.message || "Coupon generated successfully."
            );

        } catch (err) {
            console.error(
                "Coupon generation error:",
                err.response?.data || err
            );

            setCouponError(
                err.response?.data?.message ||
                err.message ||
                "Unable to generate coupon. Please try again."
            );

        } finally {
            setCouponGenerating(false);
        }
    };

    // ==========================================
    // COPY COUPON CODE
    // ==========================================

    const handleCopyCoupon = async (couponCode) => {
        try {
            await navigator.clipboard.writeText(couponCode);

            setCopiedCoupon(couponCode);

            setTimeout(() => {
                setCopiedCoupon("");
            }, 2000);

        } catch (err) {
            console.error("Copy coupon error:", err);

            setCouponError(
                "Unable to copy automatically. Please select and copy the code."
            );
        }
    };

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
    // FORMAT COUPON COINS
    // ==========================================

    const formatCoins = (value) => {
        return Number(value || 0).toLocaleString("en-IN", {
            maximumFractionDigits: 0,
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

            await fetchAllData();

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
                    onClick={fetchAllData}
                    disabled={loading || submitting || couponGenerating}
                >
                    {loading ? "Refreshing..." : "Refresh"}
                </button>
            </div>

            {/* Earnings Cards */}
            <div className="z-earnings-cards">

                {/* Affiliate Earnings */}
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

                {/* Coupon Coin Balance */}
                <div className="z-earnings-card z-coupon-card">
                    <div className="z-earnings-card-icon">
                        🪙
                    </div>

                    <div className="z-coupon-card-content">
                        <p>Coupon Coin Balance</p>

                        <h3>
                            {loading
                                ? "Loading..."
                                : formatCoins(wallet.balance)}
                        </h3>

                        <button
                            type="button"
                            className="z-generate-coupon-btn"
                            onClick={handleGenerateCoupon}
                            disabled={couponGenerating || loading}
                        >
                            {couponGenerating
                                ? "Generating..."
                                : "Generate Coupon"}
                        </button>

                        {couponMessage && (
                            <p className="z-coupon-success">
                                {couponMessage}
                            </p>
                        )}

                        {couponError && (
                            <p className="z-coupon-error">
                                {couponError}
                            </p>
                        )}

                        {coupons.length > 0 && (
                            <div className="z-generated-coupon">
                                <p>Your Generated Coupon</p>

                                <div className="z-generated-coupon-code">
                                    <strong>
                                        {coupons[0].coupon_code}
                                    </strong>

                                    <button
                                        type="button"
                                        className="z-copy-coupon-btn"
                                        onClick={() =>
                                            handleCopyCoupon(
                                                coupons[0].coupon_code
                                            )
                                        }
                                    >
                                        {copiedCoupon === coupons[0].coupon_code
                                            ? "Copied!"
                                            : "Copy"}
                                    </button>
                                </div>
                            </div>
                        )}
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
                            Track your withdrawals and their status.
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
