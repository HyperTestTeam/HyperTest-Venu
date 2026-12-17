
import { useCallback, useEffect, useRef, useState } from "react";

import {
    ArrowUpRight,
    CheckCircle2,
    Clock,
    RefreshCw,
    ShieldCheck,
    Wallet,
} from "lucide-react";
import API from "../../Services/api";
import { earningsSessionStore } from "../Dashboard/services/earningsSessionStore";
import { getCouponCoins, getWithdrawals } from "../Dashboard/services/earningsService";
import { authVersion } from "../../Services/authSession";
import SectionSkeleton, { Skeleton, SectionError } from "../../Components/Loading/SectionSkeleton";
import "./MyEarnings.css";

const EMPTY_EARNINGS = {
    total_earnings: 0,
    available_balance: 0,
    pending_withdrawal: 0,
    withdrawn_balance: 0,
};

const WALLET_CACHE_KEY = "zaylopeEarningsCache";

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
const DATE_PRESETS = [
    { value: "all", label: "All" },
    { value: "today", label: "Today" },
    { value: "yesterday", label: "Yesterday" },
    { value: "7d", label: "Last 7 days" },
    { value: "30d", label: "Last 30 days" },
];
const SORT_OPTIONS = [
    { value: "newest", label: "Newest first" },
    { value: "oldest", label: "Oldest first" },
    { value: "amount_desc", label: "Amount: High to Low" },
    { value: "amount_asc", label: "Amount: Low to High" },
];

const INITIAL_HISTORY_FILTERS = {
    preset: "all",
    fromDate: "",
    toDate: "",
    sortOrder: "newest",
};

function parseLocalDateBound(dateStr, endOfDay = false) {
    if (!dateStr) return null;
    const [y, m, d] = dateStr.split("-").map(Number);
    if (!y || !m || !d) return null;
    return endOfDay
        ? new Date(y, m - 1, d, 23, 59, 59, 999).getTime()
        : new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}

function getPresetBounds(preset, fromDate, toDate) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (preset === "today") {
        return { startMs: startOfToday.getTime(), endMs: endOfToday.getTime() };
    }
    if (preset === "yesterday") {
        const start = new Date(startOfToday);
        start.setDate(start.getDate() - 1);
        const end = new Date(endOfToday);
        end.setDate(end.getDate() - 1);
        return { startMs: start.getTime(), endMs: end.getTime() };
    }
    if (preset === "7d") {
        const start = new Date(startOfToday);
        start.setDate(start.getDate() - 6);
        return { startMs: start.getTime(), endMs: endOfToday.getTime() };
    }
    if (preset === "30d") {
        const start = new Date(startOfToday);
        start.setDate(start.getDate() - 29);
        return { startMs: start.getTime(), endMs: endOfToday.getTime() };
    }
    if (preset === "custom" || fromDate || toDate) {
        return {
            startMs: parseLocalDateBound(fromDate, false),
            endMs: parseLocalDateBound(toDate, true),
        };
    }
    return { startMs: null, endMs: null };
}

function filterAndSortRecords(items, filters) {
    const { preset, fromDate, toDate, sortOrder } = filters;
    const { startMs, endMs } = getPresetBounds(preset, fromDate, toDate);

    const filtered = items.filter((item) => {
        if (startMs === null && endMs === null) return true;
        const ts = new Date(item.created_at).getTime();
        if (!Number.isFinite(ts)) return false;
        if (startMs !== null && ts < startMs) return false;
        if (endMs !== null && ts > endMs) return false;
        return true;
    });

    return [...filtered].sort((a, b) => {
        if (sortOrder === "oldest") {
            return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        }
        if (sortOrder === "amount_desc") {
            return Number(b.amount || 0) - Number(a.amount || 0);
        }
        if (sortOrder === "amount_asc") {
            return Number(a.amount || 0) - Number(b.amount || 0);
        }
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
}

function HistoryFilterBar({ filters, onChange, onReset, label }) {
    const hasActive =
        filters.preset !== "all" ||
        Boolean(filters.fromDate) ||
        Boolean(filters.toDate) ||
        filters.sortOrder !== "newest";

    return (
        <div className="z-history-filters" role="region" aria-label={label}>
            <div className="z-preset-pills" role="group" aria-label={`${label} quick date presets`}>
                {DATE_PRESETS.map((p) => (
                    <button
                        key={p.value}
                        type="button"
                        className={`z-preset-pill${filters.preset === p.value ? " active" : ""}`}
                        onClick={() =>
                            onChange({
                                ...filters,
                                preset: p.value,
                                fromDate: "",
                                toDate: "",
                            })
                        }
                    >
                        {p.label}
                    </button>
                ))}
            </div>

            <div className="z-date-sort-controls">
                <label className="z-date-field">
                    <span>From</span>
                    <input
                        type="date"
                        value={filters.fromDate}
                        max={filters.toDate || undefined}
                        onChange={(e) =>
                            onChange({
                                ...filters,
                                preset: e.target.value || filters.toDate ? "custom" : "all",
                                fromDate: e.target.value,
                            })
                        }
                        aria-label={`${label} from date`}
                    />
                </label>

                <label className="z-date-field">
                    <span>To</span>
                    <input
                        type="date"
                        value={filters.toDate}
                        min={filters.fromDate || undefined}
                        onChange={(e) =>
                            onChange({
                                ...filters,
                                preset: filters.fromDate || e.target.value ? "custom" : "all",
                                toDate: e.target.value,
                            })
                        }
                        aria-label={`${label} to date`}
                    />
                </label>

                <label className="z-sort-field">
                    <span>Sort</span>
                    <select
                        value={filters.sortOrder}
                        onChange={(e) =>
                            onChange({ ...filters, sortOrder: e.target.value })
                        }
                        aria-label={`${label} sort order`}
                    >
                        {SORT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                                {opt.label}
                            </option>
                        ))}
                    </select>
                </label>

                {hasActive && (
                    <button
                        type="button"
                        className="z-filter-reset-btn"
                        onClick={onReset}
                    >
                        Reset
                    </button>
                )}
            </div>
        </div>
    );
}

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
        return state?.summary?.raw || cachedWallet?.earnings || EMPTY_EARNINGS;
    });

    const [withdrawals, setWithdrawals] = useState(() => cachedWallet?.withdrawals || []);

    // Coupon states
    const [coupons, setCoupons] = useState([]);
    const [couponGenerating, setCouponGenerating] = useState(false);
    const [couponError, setCouponError] = useState("");
    const [couponMessage, setCouponMessage] = useState("");
    const [copiedCoupon, setCopiedCoupon] = useState("");

    const [amount, setAmount] = useState("");
    const [paymentMethod, setPaymentMethod] = useState("BANK");
    const [upiId, setUpiId] = useState("");

    const [earningsLoading, setEarningsLoading] = useState(() => {
        if (demoMode || !token) return false;
        if (cachedWallet?.earnings) return false;
        return !earningsSessionStore.getEarningsState({ token, email }).hasLoaded;
    });
    const [walletLoading, setWalletLoading] = useState(() => {
        if (demoMode || !token) return false;
        return !cachedWallet?.wallet;
    });
    const [withdrawalsLoading, setWithdrawalsLoading] = useState(() => {
        if (demoMode || !token) return false;
        return !cachedWallet?.withdrawals;
    });
    const [refreshing, setRefreshing] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [sectionErrors, setSectionErrors] = useState({});
    const [couponsLoading, setCouponsLoading] = useState(!demoMode && Boolean(token));
    const flight = useRef(null);
    const queuedRefresh = useRef(null);
    const sectionFlights = useRef(new Map());
    const mounted = useRef(false);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    const [withdrawalMessage, setWithdrawalMessage] = useState("");
    const [withdrawalError, setWithdrawalError] = useState("");
    const [coinPage, setCoinPage] = useState(1);
    const [coinPageSize, setCoinPageSize] = useState(5);
    const [coinFilters, setCoinFilters] = useState(INITIAL_HISTORY_FILTERS);
    const [withdrawalPage, setWithdrawalPage] = useState(1);
    const [withdrawalPageSize, setWithdrawalPageSize] = useState(5);
    const [withdrawalFilters, setWithdrawalFilters] = useState(INITIAL_HISTORY_FILTERS);

    useEffect(() => {
        if (demoMode || !token) return undefined;
        return earningsSessionStore.subscribe(() => {
            const latest = earningsSessionStore.getEarningsState({ token, email });
            if (latest?.summary?.raw) {
                setEarnings(latest.summary.raw);
            }
        });
    }, [demoMode, token, email]);

    // Fetch Coupon Coins, affiliate earnings (via shared store) and withdrawals independently
    
const fetchAllData = useCallback(function loadData(_attempt = 0, { force = false, only = '' } = {}) {
    if (flight.current && !only) {
        if (!force) return flight.current;
        // A completed mutation must get fresh balances even if initial history is still pending.
        if (!queuedRefresh.current) {
            const requestedVersion = authVersion();
            queuedRefresh.current = flight.current.then(() => {
                queuedRefresh.current = null;
                if (mounted.current && requestedVersion === authVersion()) return loadData(0, { force: true });
            });
        }
        return queuedRefresh.current;
    }
    const version = authVersion();
    const current = () => mounted.current && version === authVersion();
    const cache = readWalletCache(email);
    const errors = {};
    const loaders = {
        wallet: {
            loading: setWalletLoading,
            request: () => getCouponCoins({ force }),
            save: response => {
                const data = response.data || {};
                const updated = { balance: data.balance ?? 0, transactions: data.transactions ?? [] };
                setWallet(updated); writeWalletCache(email, { wallet: updated });
            },
        },
        earnings: {
            loading: setEarningsLoading,
            request: () => earningsSessionStore.loadEarnings({ token, email, force }),
            save: summary => {
                if (!summary?.raw) throw new Error('Earnings unavailable');
                setEarnings(summary.raw); writeWalletCache(email, { earnings: summary.raw });
            },
        },
        withdrawals: {
            loading: setWithdrawalsLoading,
            request: () => getWithdrawals({ sync: force }),
            save: response => {
                const updated = response.data?.withdrawals ?? [];
                setWithdrawals(updated); writeWalletCache(email, { withdrawals: updated });
            },
        },
        coupons: {
            loading: setCouponsLoading,
            request: () => API.get('registrations/coupons/', { timeout: 25000 }),
            save: response => setCoupons(response.data?.coupons ?? []),
        },
    };
    setRefreshing(true); setError('');
    const work = Object.entries(loaders).filter(([key]) => !only || only === key).map(([key, resource]) => {
        if (sectionFlights.current.has(key)) return sectionFlights.current.get(key);
        const job = (async () => {
        if (!cache?.[key]) resource.loading(true);
        setSectionErrors(previous => ({ ...previous, [key]: '' }));
        try {
            const result = await resource.request();
            if (current()) resource.save(result);
        } catch (requestError) {
            if (!current() || requestError.code === 'ERR_CANCELED') return;
            errors[key] = `Unable to load ${key === 'wallet' ? 'Coupon Coin details' : key}. Please try again.`;
            setSectionErrors(previous => ({ ...previous, [key]: errors[key] }));
            if (key === 'wallet') setError(errors[key]);
        } finally { if (current()) resource.loading(false); }
        })();
        sectionFlights.current.set(key, job);
        void job.finally(() => { if (sectionFlights.current.get(key) === job) sectionFlights.current.delete(key); });
        return job;
    });
    const promise = Promise.allSettled(work).finally(() => {
        if (flight.current === promise) flight.current = null;
        if (current()) setRefreshing(sectionFlights.current.size > 0);
    });
    if (!only) flight.current = promise;
    return promise;
}, [token, email]);

    useEffect(() => {
        if (demoMode || !token) return undefined;
        let active = true;
        Promise.resolve().then(() => { if (active) void fetchAllData(); });
        return () => { active = false; };
    }, [demoMode, token, fetchAllData]);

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
                    <div className="z-earnings-title-row">
                        <h2>My Earnings</h2>
                        <span
                            className={`z-earnings-status-pill${Number(earnings.available_balance) > 0 ? " is-ready" : ""
                                }`}
                        >
                            {Number(earnings.available_balance) > 0 ? "Payout Ready" : "Wallet Synced"}
                        </span>
                    </div>
                    <p>
                        Track your affiliate earnings and Coupon Coins here.
                    </p>
                </div>

                <button
                    className="z-earnings-refresh"
                    onClick={() => fetchAllData(0, { force: true })}
                    disabled={refreshing || submitting || couponGenerating}
                >
                    <RefreshCw
                        size={15}
                        aria-hidden="true"
                        className={refreshing ? "z-spin" : ""}
                    />
                    <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
                </button>
            </div>

            {/* Earnings Cards */}
            <div className="z-earnings-cards">

                {/* Affiliate Earnings */}
                <div className="z-earnings-card z-cash-card">
                    <div className="z-earnings-card-icon">
                        ₹
                    </div>

                    <div className="z-cash-card-body">
                        <p>Affiliate Earnings</p>

                        <h3>
                            {earningsLoading
                                ? <Skeleton className="zp-loading-title" />
                                : sectionErrors.earnings ? "Unavailable" : `₹${formatAmount(
                                    earnings.total_earnings
                                )}`}
                        </h3>

                        <div className="z-cash-card-meta">
                            <span>Cash earnings</span>
                            {!earningsLoading && (
                                <span className="z-cash-avail-chip">
                                    Available: ₹{formatAmount(earnings.available_balance)}
                                </span>
                            )}
                        </div>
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
                            {walletLoading
                                ? <Skeleton className="zp-loading-title" />
                                : sectionErrors.wallet ? "Unavailable" : formatCoins(wallet.balance)}
                        </h3>

                        <button
                            type="button"
                            className="z-generate-coupon-btn"
                            onClick={handleGenerateCoupon}
                            disabled={couponGenerating || walletLoading}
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

            {sectionErrors.earnings && <SectionError message={sectionErrors.earnings} onRetry={() => fetchAllData(0, { force: true, only: 'earnings' })} />}
            {couponsLoading && <span className="zp-loading-sr" role="status">Loading generated coupons</span>}
            {sectionErrors.coupons && <SectionError message={sectionErrors.coupons} onRetry={() => fetchAllData(0, { only: 'coupons' })} />}
            {!couponsLoading && !sectionErrors.coupons && !coupons.length && <p className="z-earnings-message">No generated coupons yet.</p>}
            {/* Earnings Overview */}
            <section className="z-earnings-section">
                <h3>Earnings Overview</h3>

                {earningsLoading ? <SectionSkeleton kind="metrics" label="Loading earnings summary" count={4} /> : sectionErrors.earnings ? <p role="status">Earnings summary is temporarily unavailable.</p> : <div className="z-earnings-overview">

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

                }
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

                    </div>

                    {/* Earnings Overview */}
                    <section className="z-earnings-section">
                        <div className="z-overview-head">
                            <h3>Earnings Overview</h3>
                            <span className="z-overview-pill">Live Summary</span>
                        </div>

                        <div className="z-earnings-overview">
                            <div className="z-overview-card z-overview-tile is-total">
                                <span className="z-overview-icon" aria-hidden="true">
                                    <Wallet size={20} />
                                </span>
                                <div className="z-overview-meta">
                                    <span>Total Earnings</span>
                                    <strong>
                                        ₹{formatAmount(earnings.total_earnings)}
                                    </strong>
                                </div>
                            </div>

                            <div className="z-overview-card z-overview-tile is-available">
                                <span className="z-overview-icon" aria-hidden="true">
                                    <CheckCircle2 size={20} />
                                </span>
                                <div className="z-overview-meta">
                                    <span>Available Balance</span>
                                    <strong>
                                        ₹{formatAmount(earnings.available_balance)}
                                    </strong>
                                </div>
                            </div>

                {walletLoading ? (
                    <SectionSkeleton kind="notifications" label="Loading Coupon Coin transactions" count={3} />
                ) : error ? (
                    <SectionError message={error} onRetry={() => fetchAllData(0, { only: 'wallet' })} />
                ) : wallet.transactions.length === 0 ? (
                    <div className="z-earnings-message">
                        No Coupon Coin transactions found.
                    </div>
                ) : (() => {
                    const filteredCoins = filterAndSortRecords(wallet.transactions, coinFilters);
                    const totalCoins = filteredCoins.length;
                    const safeCoinPage = Math.min(coinPage, Math.max(1, Math.ceil(totalCoins / coinPageSize)));
                    const coinSlice = filteredCoins.slice(
                        (safeCoinPage - 1) * coinPageSize,
                        safeCoinPage * coinPageSize
                    );
                    return (
                        <>
                            <HistoryFilterBar
                                filters={coinFilters}
                                onChange={(next) => {
                                    setCoinFilters(next);
                                    setCoinPage(1);
                                }}
                                onReset={() => {
                                    setCoinFilters(INITIAL_HISTORY_FILTERS);
                                    setCoinPage(1);
                                }}
                                label="Coupon Coin History filters"
                            />
                            {totalCoins === 0 ? (
                                <div className="z-earnings-message z-filter-empty">
                                    <span>No Coupon Coin transactions match the selected date range.</span>
                                    <button
                                        type="button"
                                        className="z-filter-reset-btn"
                                        onClick={() => {
                                            setCoinFilters(INITIAL_HISTORY_FILTERS);
                                            setCoinPage(1);
                                        }}
                                    >
                                        Reset filters
                                    </button>
                                </div>
                            </div>

                {withdrawalsLoading ? (
                    <SectionSkeleton kind="notifications" label="Loading withdrawal history" count={3} />
                ) : sectionErrors.withdrawals ? <SectionError message={sectionErrors.withdrawals} onRetry={() => fetchAllData(0, { force: true, only: 'withdrawals' })} /> : withdrawals.length === 0 ? (
                    <div className="z-earnings-message">
                        No withdrawal requests found.
                    </div>
                ) : (() => {
                    const filteredWithdrawals = filterAndSortRecords(withdrawals, withdrawalFilters);
                    const totalWithdrawals = filteredWithdrawals.length;
                    const safeWithdrawalPage = Math.min(
                        withdrawalPage,
                        Math.max(1, Math.ceil(totalWithdrawals / withdrawalPageSize))
                    );
                    const withdrawalSlice = filteredWithdrawals.slice(
                        (safeWithdrawalPage - 1) * withdrawalPageSize,
                        safeWithdrawalPage * withdrawalPageSize
                    );
                    return (
                        <>
                            <HistoryFilterBar
                                filters={withdrawalFilters}
                                onChange={(next) => {
                                    setWithdrawalFilters(next);
                                    setWithdrawalPage(1);
                                }}
                                onReset={() => {
                                    setWithdrawalFilters(INITIAL_HISTORY_FILTERS);
                                    setWithdrawalPage(1);
                                }}
                                label="Withdrawal History filters"
                            />
                            {totalWithdrawals === 0 ? (
                                <div className="z-earnings-message z-filter-empty">
                                    <span>No withdrawal requests match the selected date range.</span>
                                    <button
                                        type="button"
                                        className="z-filter-reset-btn"
                                        onClick={() => {
                                            setWithdrawalFilters(INITIAL_HISTORY_FILTERS);
                                            setWithdrawalPage(1);
                                        }}
                                    >
                                        Reset filters
                                    </button>
                                </div>
                            </div>
                        </div>

                                        {(() => {
                                            const avail = Math.max(0, Number(earnings.available_balance) || 0);
                                            const pend = Math.max(0, Number(earnings.pending_withdrawal) || 0);
                                            const paid = Math.max(0, Number(earnings.withdrawn_balance) || 0);
                                            const sum = avail + pend + paid;
                                            const availPct = sum > 0 ? (avail / sum) * 100 : 0;
                                            const pendPct = sum > 0 ? (pend / sum) * 100 : 0;
                                            const paidPct = sum > 0 ? (paid / sum) * 100 : 0;
                                            return (
                                                <div className="z-earnings-distribution">
                                                    <div className="z-distribution-bar" aria-hidden="true">
                                                        {availPct > 0 && (
                                                            <span className="is-available" style={{ width: `${availPct}%` }} />
                                                        )}
                                                        {pendPct > 0 && (
                                                            <span className="is-pending" style={{ width: `${pendPct}%` }} />
                                                        )}
                                                        {paidPct > 0 && (
                                                            <span className="is-withdrawn" style={{ width: `${paidPct}%` }} />
                                                        )}
                                                    </div>
                                                    <div className="z-distribution-legend">
                                                        <span><i className="is-available" />Available</span>
                                                        <span><i className="is-pending" />Pending</span>
                                                        <span><i className="is-withdrawn" />Withdrawn</span>
                                                    </div>
                                                </div>
                                            );
                                        })()}

                                        <p className="z-earnings-note">
                                            Your available balance can be used to withdraw earnings.
                                        </p>
                                    </section>

                                    {/* Withdrawal Form */}
                                    <section className="z-earnings-section z-withdraw-section">
                                        <div className="z-withdraw-header">
                                            <div>
                                                <div className="z-withdraw-title-row">
                                                    <h3>Withdraw Earnings</h3>
                                                    <span className="z-withdraw-trust-pill">
                                                        <ShieldCheck size={13} aria-hidden="true" />
                                                        UPI &amp; Bank
                                                    </span>
                                                </div>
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
                                            className={`z-withdrawal-form${paymentMethod === "UPI" ? " z-has-upi" : ""}`}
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
                                                    earningsLoading ||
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

                                        {walletLoading ? (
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
                                            const filteredCoins = filterAndSortRecords(wallet.transactions, coinFilters);
                                            const totalCoins = filteredCoins.length;
                                            const safeCoinPage = Math.min(coinPage, Math.max(1, Math.ceil(totalCoins / coinPageSize)));
                                            const coinSlice = filteredCoins.slice(
                                                (safeCoinPage - 1) * coinPageSize,
                                                safeCoinPage * coinPageSize
                                            );
                                            return (
                                                <>
                                                    <HistoryFilterBar
                                                        filters={coinFilters}
                                                        onChange={(next) => {
                                                            setCoinFilters(next);
                                                            setCoinPage(1);
                                                        }}
                                                        onReset={() => {
                                                            setCoinFilters(INITIAL_HISTORY_FILTERS);
                                                            setCoinPage(1);
                                                        }}
                                                        label="Coupon Coin History filters"
                                                    />
                                                    {totalCoins === 0 ? (
                                                        <div className="z-earnings-message z-filter-empty">
                                                            <span>No Coupon Coin transactions match the selected date range.</span>
                                                            <button
                                                                type="button"
                                                                className="z-filter-reset-btn"
                                                                onClick={() => {
                                                                    setCoinFilters(INITIAL_HISTORY_FILTERS);
                                                                    setCoinPage(1);
                                                                }}
                                                            >
                                                                Reset filters
                                                            </button>
                                                        </div>
                                                    ) : (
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
                                                    )}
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

                                        {withdrawalsLoading ? (
                                            <div className="z-earnings-message">
                                                Loading withdrawal history...
                                            </div>
                                        ) : withdrawals.length === 0 ? (
                                            <div className="z-earnings-message">
                                                No withdrawal requests found.
                                            </div>
                                        ) : (() => {
                                            const filteredWithdrawals = filterAndSortRecords(withdrawals, withdrawalFilters);
                                            const totalWithdrawals = filteredWithdrawals.length;
                                            const safeWithdrawalPage = Math.min(
                                                withdrawalPage,
                                                Math.max(1, Math.ceil(totalWithdrawals / withdrawalPageSize))
                                            );
                                            const withdrawalSlice = filteredWithdrawals.slice(
                                                (safeWithdrawalPage - 1) * withdrawalPageSize,
                                                safeWithdrawalPage * withdrawalPageSize
                                            );
                                            return (
                                                <>
                                                    <HistoryFilterBar
                                                        filters={withdrawalFilters}
                                                        onChange={(next) => {
                                                            setWithdrawalFilters(next);
                                                            setWithdrawalPage(1);
                                                        }}
                                                        onReset={() => {
                                                            setWithdrawalFilters(INITIAL_HISTORY_FILTERS);
                                                            setWithdrawalPage(1);
                                                        }}
                                                        label="Withdrawal History filters"
                                                    />
                                                    {totalWithdrawals === 0 ? (
                                                        <div className="z-earnings-message z-filter-empty">
                                                            <span>No withdrawal requests match the selected date range.</span>
                                                            <button
                                                                type="button"
                                                                className="z-filter-reset-btn"
                                                                onClick={() => {
                                                                    setWithdrawalFilters(INITIAL_HISTORY_FILTERS);
                                                                    setWithdrawalPage(1);
                                                                }}
                                                            >
                                                                Reset filters
                                                            </button>
                                                        </div>
                                                    ) : (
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
                                                    )}
                                                </>
                                            );
                                        })()}
                                    </section>

                                </div>
                                );
}

                                export default MyEarnings;
