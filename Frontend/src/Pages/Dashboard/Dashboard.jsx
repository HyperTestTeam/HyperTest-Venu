
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./Dashboard.css";

import Converter from "../Converter/Converter";
import MyAccount from "../MyAccount/MyAccount";
import MyEarnings from "../MyEarnings/MyEarnings";
import productAPI from "../../Services/productAPI";

const menuItems = [
    { icon: "⌂", name: "Home" },
    { icon: "↗", name: "Converter" },
    { icon: "▣", name: "Stores" },
    { icon: "◉", name: "My Account" },
    { icon: "₹", name: "My Earnings" },
    { icon: "↝", name: "My Activity" },
    { icon: "✥", name: "Contests" },
    { icon: "◉", name: "Flash Deals" },
    { icon: "↗", name: "Most Shared Deals" },
    { icon: "★", name: "Best Deals" },
    { icon: "⚙", name: "Settings" }
];

const tutorials = [
    {
        title: "What is ZAYLOPE?",
        subtitle: "Learn how to earn money",
        style: "tutorial-one"
    },
    {
        title: "Earning Links",
        subtitle: "Learn to create earning links",
        style: "tutorial-two"
    },
    {
        title: "How to Find Stores",
        subtitle: "Explore shopping stores",
        style: "tutorial-three"
    },
    {
        title: "How to Convert Links",
        subtitle: "Convert links and share",
        style: "tutorial-four"
    }
];

const stores = [
    { name: "Zaylo", logo: "Zaylo", style: "zaylo" },
    { name: "Amazon", logo: "amazon.in", style: "amazon" },
    { name: "Flipkart", logo: "Flipkart", style: "flipkart" },
    { name: "AJIO", logo: "AJIO", style: "ajio" },
    { name: "Myntra", logo: "M", style: "myntra" },
    { name: "Shopsy", logo: "SHOPSY", style: "shopsy" },
    { name: "Dot & Key", logo: "DOT & KEY", style: "dotkey" }
];

const banners = [
    {
        title: "Discover Amazing Deals",
        subtitle: "Share offers and explore exciting shopping deals.",
        style: "banner-one"
    },
    {
        title: "Shop Smart. Share More.",
        subtitle: "Explore exciting shopping offers.",
        style: "banner-two"
    },
    {
        title: "Your Earning Journey Starts Here",
        subtitle: "Discover deals across popular stores.",
        style: "banner-three"
    }
];

// E-commerce API endpoints
const productEndpoints = {
    Stores: "products/",
    "Flash Deals": "products/flash-deals/",
    "Most Shared Deals": "products/most-shared/",
    "Best Deals": "products/today-top-deals/"
};

function getFirstName() {
    const savedName = sessionStorage.getItem("zaylopeUserName");

    if (savedName && savedName.trim()) {
        return savedName.trim();
    }

    const savedEmail = sessionStorage.getItem("zaylopeEmail");

    if (savedEmail && savedEmail.includes("@")) {
        const emailName = savedEmail.split("@")[0].split(/[._-]/)[0];

        return emailName.charAt(0).toUpperCase() + emailName.slice(1);
    }

    return "User";
}

// Handle different API response formats
function getProductList(data) {
    if (Array.isArray(data)) {
        return data;
    }

    if (Array.isArray(data?.results)) {
        return data.results;
    }

    if (Array.isArray(data?.products)) {
        return data.products;
    }

    return [];
}

// Get product image from API
function getProductImage(product) {
    if (typeof product?.images === "string" && product.images.trim()) {
        return product.images.trim();
    }

    if (Array.isArray(product?.product_images)) {
        const firstImage = product.product_images[0];

        if (typeof firstImage === "string") {
            return firstImage;
        }

        if (firstImage && typeof firstImage === "object") {
            return (
                firstImage.image_url ||
                firstImage.image ||
                firstImage.image_file ||
                firstImage.url ||
                ""
            );
        }
    }

    return "";
}

// Format Indian Rupee prices
function formatPrice(value) {
    if (
        value === null ||
        value === undefined ||
        value === ""
    ) {
        return "Price unavailable";
    }

    const amount = Number(value);

    if (!Number.isFinite(amount)) {
        return "Price unavailable";
    }

    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    }).format(amount);
}

// Reusable product card grid
function ProductGrid({ products, activeMenu }) {
    if (!products.length) {
        return (
            <div className="z-product-empty">
                <span>🛍️</span>
                <h3>No products available</h3>
                <p>
                    Products for this section are not available right now.
                    Please check again later.
                </p>
            </div>
        );
    }

    return (
        <div className="z-product-grid">
            {products.map((product) => {
                const image = getProductImage(product);

                const regularPrice = Number(product.selling_price);
                const flashPrice = Number(product.flash_deal_price);
                const mrp = Number(product.mrp);
                const discount = Number(product.discount_percentage);

                const hasFlashPrice =
                    activeMenu === "Flash Deals" &&
                    product.flash_deal_price !== null &&
                    product.flash_deal_price !== undefined &&
                    product.flash_deal_price !== "" &&
                    Number.isFinite(flashPrice) &&
                    flashPrice > 0;

                const finalPrice = hasFlashPrice
                    ? flashPrice
                    : regularPrice;

                const hasValidPrice = Number.isFinite(finalPrice);

                const hasMRP =
                    Number.isFinite(mrp) &&
                    mrp > finalPrice;

                return (
                    <article
                        className="z-product-card"
                        key={product.id || product.product_id}
                    >
                        <div className="z-product-image">
                            {image ? (
                                <img
                                    src={image}
                                    alt={product.product_name || "Product"}
                                    onError={(event) => {
                                        event.currentTarget.style.display = "none";
                                        event.currentTarget.nextElementSibling.style.display = "flex";
                                    }}
                                />
                            ) : null}

                            <div
                                className="z-product-image-fallback"
                                style={{
                                    display: image ? "none" : "flex"
                                }}
                            >
                                <span>🛍️</span>
                            </div>

                            {hasFlashPrice && (
                                <span className="z-product-flash-badge">
                                    FLASH DEAL
                                </span>
                            )}

                            {Number.isFinite(discount) && discount > 0 && (
                                <span className="z-product-discount-badge">
                                    {Math.round(discount)}% OFF
                                </span>
                            )}
                        </div>

                        <div className="z-product-details">
                            <p className="z-product-brand">
                                {product.brand || product.category || "ZAYLO"}
                            </p>

                            <h3>
                                {product.product_name || "Unnamed Product"}
                            </h3>

                            {product.subcategory && (
                                <p className="z-product-category">
                                    {product.subcategory}
                                </p>
                            )}

                            <div className="z-product-prices">
                                <strong>
                                    {hasValidPrice
                                        ? formatPrice(finalPrice)
                                        : "Price unavailable"}
                                </strong>

                                {hasMRP && (
                                    <span>
                                        {formatPrice(mrp)}
                                    </span>
                                )}
                            </div>

                            <p
                                className={`z-product-stock ${
                                    product.in_stock
                                        ? "in-stock"
                                        : "out-of-stock"
                                }`}
                            >
                                {product.in_stock
                                    ? "● In Stock"
                                    : "● Out of Stock"}
                            </p>

                            {activeMenu === "Most Shared Deals" && (
                                <p className="z-product-shares">
                                    ↗ Shared {product.share_count ?? 0} times
                                </p>
                            )}

                            {product.product_id && (
                                <p className="z-product-id">
                                    Product ID: {product.product_id}
                                </p>
                            )}
                        </div>
                    </article>
                );
            })}
        </div>
    );
}

export default function Dashboard() {
    const [activeMenu, setActiveMenu] = useState("Home");
    const [bannerIndex, setBannerIndex] = useState(0);
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    // Product API states
    const [products, setProducts] = useState([]);
    const [productsLoading, setProductsLoading] = useState(false);
    const [productsError, setProductsError] = useState("");
    const [refreshProducts, setRefreshProducts] = useState(0);

    const navigate = useNavigate();

    const userName = getFirstName();
    const userInitial = userName.charAt(0).toUpperCase();

    // Fetch products when a product section is opened
    useEffect(() => {
        const endpoint = productEndpoints[activeMenu];

        if (!endpoint) {
            setProducts([]);
            setProductsError("");
            setProductsLoading(false);
            return;
        }

        let isMounted = true;

        const fetchProducts = async () => {
            setProductsLoading(true);
            setProductsError("");
            setProducts([]);

            try {
                const response = await productAPI.get(endpoint);

                const productList = getProductList(response.data);

                if (isMounted) {
                    setProducts(productList);
                }
            } catch (error) {
                console.error(
                    `Error fetching ${activeMenu}:`,
                    error.response?.data || error.message
                );

                if (isMounted) {
                    setProductsError(
                        error.response?.data?.detail ||
                        error.response?.data?.message ||
                        `Unable to load ${activeMenu}. Please try again.`
                    );
                }
            } finally {
                if (isMounted) {
                    setProductsLoading(false);
                }
            }
        };

        fetchProducts();

        return () => {
            isMounted = false;
        };
    }, [activeMenu, refreshProducts]);

    const handleLogout = () => {
        sessionStorage.removeItem("zaylopeToken");
        sessionStorage.removeItem("zaylopeUserName");
        sessionStorage.removeItem("zaylopeEmail");

        navigate("/login", { replace: true });
    };

    const changeBanner = (direction) => {
        setBannerIndex((current) =>
            (current + direction + banners.length) % banners.length
        );
    };

    const openMenu = (name) => {
        setActiveMenu(name);
        setIsProfileOpen(false);
        setIsSidebarOpen(false);

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    };

    const toggleSidebar = () => {
        setIsSidebarOpen((prev) => !prev);
        setIsProfileOpen(false);
    };

    // Product section renderer
    const renderProductSection = () => {
        const descriptions = {
            Stores: "Explore all available products from our E-commerce platform.",
            "Flash Deals": "Discover products available in exciting flash deals.",
            "Most Shared Deals": "Explore the products shared most frequently.",
            "Best Deals": "Discover today's top shopping deals."
        };

        return (
            <section className="z-stores-page">
                <div className="z-stores-page-heading">
                    <h2>
                        {activeMenu === "Stores"
                            ? "All Products"
                            : activeMenu}
                    </h2>

                    <p>{descriptions[activeMenu]}</p>
                </div>

                {productsLoading ? (
                    <div className="z-product-loading">
                        <div className="z-product-spinner"></div>
                        <p>Loading products...</p>
                    </div>
                ) : productsError ? (
                    <div className="z-product-error">
                        <span>⚠️</span>
                        <h3>Unable to load products</h3>
                        <p>{productsError}</p>

                        <button
                            type="button"
                            onClick={() =>
                                setRefreshProducts((prev) => prev + 1)
                            }
                        >
                            Try Again
                        </button>
                    </div>
                ) : (
                    <>
                        <p className="z-product-count">
                            {products.length} product
                            {products.length !== 1 ? "s" : ""} found
                        </p>

                        <ProductGrid
                            products={products}
                            activeMenu={activeMenu}
                        />
                    </>
                )}
            </section>
        );
    };

    return (
        <div className="z-dashboard">

            {/* LEFT SIDEBAR */}
            <div
                className={`z-sidebar-column ${
                    isSidebarOpen ? "sidebar-open" : ""
                }`}
            >
                <div className="z-sidebar-brand">
                    <Link to="/" className="z-brand">
                        <span className="z-brand-icon">Z</span>
                        <span className="z-brand-text">
                            Zaylo<span>Pe</span>
                        </span>
                    </Link>
                </div>

                <aside className="z-sidebar">
                    <div className="z-profile-card">
                        <div className="z-profile-avatar">
                            {userInitial}
                        </div>

                        <p>Welcome back</p>
                        <h4>{userName}</h4>
                    </div>

                    <nav className="z-side-menu">
                        {menuItems.map((item) => (
                            <button
                                key={item.name}
                                type="button"
                                className={`z-menu-item ${
                                    activeMenu === item.name ? "selected" : ""
                                }`}
                                onClick={() => openMenu(item.name)}
                            >
                                <span className="z-menu-icon">
                                    {item.icon}
                                </span>

                                <span>{item.name}</span>
                            </button>
                        ))}
                    </nav>

                    <button
                        type="button"
                        className="z-logout"
                        onClick={handleLogout}
                    >
                        <span>↪</span> Logout
                    </button>
                </aside>
            </div>

            {/* MOBILE SIDEBAR OVERLAY */}
            {isSidebarOpen && (
                <button
                    type="button"
                    className="z-sidebar-overlay"
                    onClick={() => setIsSidebarOpen(false)}
                    aria-label="Close navigation menu"
                />
            )}

            {/* MAIN AREA */}
            <div className="z-main-area">

                {/* TOP NAVIGATION */}
                <header className="z-topbar">
                    <div className="z-mobile-header">
                        <Link to="/" className="z-mobile-brand">
                            <span className="z-brand-icon">Z</span>
                            <span className="z-brand-text">
                                Zaylo<span>Pe</span>
                            </span>
                        </Link>

                        <button
                            type="button"
                            className={`z-hamburger ${
                                isSidebarOpen ? "active" : ""
                            }`}
                            onClick={toggleSidebar}
                            aria-label={
                                isSidebarOpen ? "Close menu" : "Open menu"
                            }
                            aria-expanded={isSidebarOpen}
                        >
                            <span></span>
                            <span></span>
                            <span></span>
                        </button>
                    </div>

                    <div className="z-search">
                        <span>⌕</span>
                        <input
                            type="text"
                            placeholder="Search for stores"
                        />
                    </div>

                    <div className="z-top-actions">
                        <button
                            type="button"
                            className="z-addon-button"
                        >
                            <span className="z-addon-icon">◉</span>
                            Add Our Extension
                        </button>

                        <button
                            type="button"
                            className="z-earnings-button"
                            onClick={() => openMenu("My Earnings")}
                        >
                            <span className="z-earnings-icon">₹</span>
                            <span>Earnings ₹0.00</span>

                            <svg
                                className="z-chevron"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                            >
                                <path d="m6 9 6 6 6-6" />
                            </svg>
                        </button>

                        <button
                            type="button"
                            className="z-notification"
                            aria-label="Notifications"
                        >
                            <svg
                                viewBox="0 0 24 24"
                                className="z-bell-icon"
                                aria-hidden="true"
                            >
                                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z" />
                                <path d="M10 21h4" />
                            </svg>

                            <span className="z-notification-count">1</span>
                        </button>

                        {/* PROFILE DROPDOWN */}
                        <div className="z-profile-dropdown-wrapper">
                            <button
                                type="button"
                                className="z-top-profile"
                                onClick={() =>
                                    setIsProfileOpen((prev) => !prev)
                                }
                                aria-expanded={isProfileOpen}
                                aria-haspopup="true"
                            >
                                <svg
                                    viewBox="0 0 24 24"
                                    className="z-profile-icon"
                                    aria-hidden="true"
                                >
                                    <circle cx="12" cy="8" r="4" />
                                    <path d="M4 21a8 8 0 0 1 16 0" />
                                </svg>

                                <span>Profile</span>

                                <svg
                                    className={`z-chevron ${
                                        isProfileOpen ? "rotated" : ""
                                    }`}
                                    viewBox="0 0 24 24"
                                    aria-hidden="true"
                                >
                                    <path d="m6 9 6 6 6-6" />
                                </svg>
                            </button>

                            {isProfileOpen && (
                                <div className="z-profile-dropdown">
                                    <button
                                        type="button"
                                        className="z-dropdown-item"
                                        onClick={() =>
                                            openMenu("My Account")
                                        }
                                    >
                                        <span className="z-dropdown-account-icon">
                                            ●
                                        </span>
                                        <span>My Account</span>
                                    </button>

                                    <div className="z-dropdown-divider"></div>

                                    <button
                                        type="button"
                                        className="z-dropdown-item logout-item"
                                        onClick={handleLogout}
                                    >
                                        <span className="z-dropdown-logout-icon">
                                            ⇥
                                        </span>
                                        <span>Logout</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                {/* PAGE CONTENT */}
                <main className="z-content">

                    {/* HOME PAGE */}
                    {activeMenu === "Home" ? (
                        <>
                            {/* PROMOTIONAL BANNER */}
                            <section className="z-banner-section">
                                <button
                                    type="button"
                                    className="z-banner-arrow left"
                                    onClick={() => changeBanner(-1)}
                                    aria-label="Previous banner"
                                >
                                    ‹
                                </button>

                                <div
                                    className={`z-banner ${banners[bannerIndex].style}`}
                                >
                                    <div className="z-banner-content">
                                        <span className="z-banner-tag">
                                            ZAYLOPE OFFERS
                                        </span>

                                        <h1>
                                            {banners[bannerIndex].title}
                                        </h1>

                                        <p>
                                            {banners[bannerIndex].subtitle}
                                        </p>

                                        <button
                                            type="button"
                                            onClick={() => openMenu("Stores")}
                                        >
                                            Explore Stores
                                        </button>
                                    </div>

                                    <div className="z-banner-art">
                                        <span>🛍️</span>
                                        <span>₹</span>
                                        <span>🎁</span>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    className="z-banner-arrow right"
                                    onClick={() => changeBanner(1)}
                                    aria-label="Next banner"
                                >
                                    ›
                                </button>

                                <div className="z-banner-dots">
                                    {banners.map((banner, index) => (
                                        <button
                                            type="button"
                                            key={banner.title}
                                            aria-label={`Show banner ${index + 1}`}
                                            className={
                                                bannerIndex === index
                                                    ? "active"
                                                    : ""
                                            }
                                            onClick={() =>
                                                setBannerIndex(index)
                                            }
                                        />
                                    ))}
                                </div>
                            </section>

                            {/* TUTORIAL CARDS */}
                            <section className="z-tutorial-section">
                                <div className="z-horizontal-cards">
                                    {tutorials.map((item) => (
                                        <button
                                            type="button"
                                            className="z-tutorial-card"
                                            key={item.title}
                                            onClick={() =>
                                                openMenu("My Account")
                                            }
                                        >
                                            <div
                                                className={`z-tutorial-image ${item.style}`}
                                            >
                                                <span className="z-tutorial-symbol">
                                                    ▶
                                                </span>

                                                <h3>{item.title}</h3>
                                            </div>

                                            <p>{item.subtitle}</p>
                                        </button>
                                    ))}
                                </div>
                            </section>

                            {/* TRENDING STORES */}
                            <section className="z-section">
                                <div className="z-section-heading">
                                    <h2>Trending Stores</h2>

                                    <button
                                        type="button"
                                        onClick={() => openMenu("Stores")}
                                    >
                                        View All ›
                                    </button>
                                </div>

                                <div className="z-store-grid">
                                    {stores.map((store) => (
                                        <div
                                            className="z-store-card"
                                            key={store.name}
                                        >
                                            <div
                                                className={`z-store-logo ${store.style}`}
                                            >
                                                {store.logo}
                                            </div>

                                            <h4>{store.name}</h4>
                                            <p>Earn through offers</p>

                                            <div className="z-store-actions">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        openMenu("Stores")
                                                    }
                                                >
                                                    Share
                                                </button>

                                                <button
                                                    type="button"
                                                    className="z-share-icon"
                                                    onClick={() =>
                                                        openMenu("Stores")
                                                    }
                                                    aria-label={`More about ${store.name}`}
                                                >
                                                    ↗
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </section>

                            {/* EARNING ALERTS */}
                            <section className="z-earning-alert">
                                <div className="z-alert-icon">🔔</div>

                                <div className="z-alert-content">
                                    <h2>Earning Alerts</h2>
                                    <p>
                                        Your latest earning updates and shopping
                                        offers will appear here.
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => openMenu("My Earnings")}
                                >
                                    View Updates
                                </button>
                            </section>

                            {/* SALE CALENDAR */}
                            <section className="z-sale-section">
                                <h2 className="z-sale-heading">
                                    Sale Calendar
                                </h2>

                                <div className="z-sale-table">
                                    <div className="z-sale-table-header">
                                        <div>Brand</div>
                                        <div>Sale Date</div>
                                    </div>

                                    {stores.map((store) => (
                                        <div
                                            className="z-sale-row"
                                            key={store.name}
                                        >
                                            <div className="z-sale-brand">
                                                <div
                                                    className={`z-sale-logo ${store.style}`}
                                                >
                                                    {store.logo}
                                                </div>

                                                <div className="z-sale-details">
                                                    <h4>
                                                        {store.name}{" "}
                                                        {store.name === "Myntra"
                                                            ? "Grand Wedding Sale 💗"
                                                            : store.name === "AJIO"
                                                            ? "Clearance Sale 🛍️"
                                                            : store.name === "Dot & Key"
                                                            ? "Glow Sale ✨"
                                                            : "Shopping Sale ✨"}
                                                    </h4>

                                                    <p>
                                                        {store.name}
                                                        <span className="z-live-dot"></span>
                                                        <span className="z-live-text">
                                                            Live
                                                        </span>
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="z-sale-date">
                                                <span className="z-live-dot"></span>
                                                <span className="z-live-text">
                                                    Live
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </section>

                            {/* FLASH DEALS HOME SECTION */}
                            <section className="z-section z-flash-section">
                                <div className="z-section-heading">
                                    <h2>Flash Deals</h2>

                                    <button
                                        type="button"
                                        onClick={() =>
                                            openMenu("Flash Deals")
                                        }
                                    >
                                        View All →
                                    </button>
                                </div>

                                <div className="z-flash-grid">
                                    <div className="z-flash-card">
                                        <div className="z-flash-icon">⚡</div>
                                        <h3>Today's Best Deals</h3>
                                        <p>
                                            Discover exciting offers from
                                            popular stores.
                                        </p>
                                        <span>Explore Deals →</span>
                                    </div>

                                    <div className="z-flash-card">
                                        <div className="z-flash-icon">🔥</div>
                                        <h3>Trending Offers</h3>
                                        <p>
                                            Explore popular shopping offers
                                            and discounts.
                                        </p>
                                        <span>Explore Offers →</span>
                                    </div>

                                    <div className="z-flash-card">
                                        <div className="z-flash-icon">🛍️</div>
                                        <h3>Popular Stores</h3>
                                        <p>
                                            Find offers from your favourite
                                            shopping brands.
                                        </p>
                                        <span>Explore Stores →</span>
                                    </div>
                                </div>
                            </section>

                            {/* MOST SHARED DEALS HOME SECTION */}
                            <section className="z-section z-most-shared-section">
                                <div className="z-section-heading">
                                    <h2>Most Shared Deals</h2>

                                    <button
                                        type="button"
                                        onClick={() =>
                                            openMenu("Most Shared Deals")
                                        }
                                    >
                                        View All →
                                    </button>
                                </div>

                                <div className="z-shared-grid">
                                    <div className="z-shared-card">
                                        <div className="z-shared-image">
                                            <span>🛍️</span>
                                            <small>Popular</small>
                                        </div>

                                        <div className="z-shared-info">
                                            <h3>Popular Shopping Deals</h3>
                                            <p>Amazon</p>

                                            <div className="z-shared-bottom">
                                                <span>Most Shared</span>
                                                <strong>↗ Popular</strong>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="z-shared-card">
                                        <div className="z-shared-image">
                                            <span>👗</span>
                                            <small>Trending</small>
                                        </div>

                                        <div className="z-shared-info">
                                            <h3>Fashion & Lifestyle Deals</h3>
                                            <p>Myntra</p>

                                            <div className="z-shared-bottom">
                                                <span>Most Shared</span>
                                                <strong>↗ Popular</strong>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="z-shared-card">
                                        <div className="z-shared-image">
                                            <span>✨</span>
                                            <small>Popular</small>
                                        </div>

                                        <div className="z-shared-info">
                                            <h3>Beauty & Lifestyle Offers</h3>
                                            <p>AJIO</p>

                                            <div className="z-shared-bottom">
                                                <span>Most Shared</span>
                                                <strong>↗ Popular</strong>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </section>
                        </>
                    ) : activeMenu === "Converter" ? (
                        <Converter />
                    ) : activeMenu === "My Account" ? (
                        <MyAccount />
                    ) : activeMenu === "My Earnings" ? (
                        <MyEarnings />
                    ) : productEndpoints[activeMenu] ? (
                        renderProductSection()
                    ) : (
                        <section className="z-other-page">
                            <h2>{activeMenu}</h2>
                            <p>Welcome to ZAYLOPE {activeMenu}.</p>

                            <div className="z-other-placeholder">
                                <span>📊</span>
                                <h3>{activeMenu}</h3>
                                <p>
                                    This section is ready for its functionality
                                    to be connected.
                                </p>
                            </div>
                        </section>
                    )}

                    {/* RESPONSIVE DASHBOARD FOOTER */}
                    <footer className="z-dashboard-footer">
                        <div className="z-footer-top">
                            <div className="z-footer-brand">
                                <Link to="/" className="z-footer-logo">
                                    Zaylo<span>Pe</span>
                                </Link>

                                <p>Shop Smarter. Earn More.</p>

                                <span className="z-footer-description">
                                    Discover deals, share offers and make your
                                    shopping more rewarding.
                                </span>
                            </div>

                            <div className="z-footer-links">
                                <h4>Quick Links</h4>

                                <button
                                    type="button"
                                    onClick={() => openMenu("Home")}
                                >
                                    Home
                                </button>

                                <button
                                    type="button"
                                    onClick={() => openMenu("Converter")}
                                >
                                    Converter
                                </button>

                                <button
                                    type="button"
                                    onClick={() => openMenu("Stores")}
                                >
                                    Stores
                                </button>

                                <button
                                    type="button"
                                    onClick={() => openMenu("My Earnings")}
                                >
                                    My Earnings
                                </button>
                            </div>

                            <div className="z-footer-links">
                                <h4>My Account</h4>

                                <button
                                    type="button"
                                    onClick={() => openMenu("My Account")}
                                >
                                    My Profile
                                </button>

                                <button
                                    type="button"
                                    onClick={() => openMenu("My Activity")}
                                >
                                    My Activity
                                </button>

                                <button
                                    type="button"
                                    onClick={() => openMenu("Settings")}
                                >
                                    Settings
                                </button>

                                <button
                                    type="button"
                                    onClick={handleLogout}
                                >
                                    Logout
                                </button>
                            </div>

                            <div className="z-footer-contact">
                                <h4>Stay Connected</h4>

                                <p>
                                    Thank you for being part of the ZayloPe
                                    community.
                                </p>

                                <span>
                                    Shop smarter. Share more. Earn more.
                                </span>
                            </div>
                        </div>

                        <div className="z-footer-bottom">
                            <p>© 2026 ZAYLOPE. All Rights Reserved.</p>
                            <p>
                                Made for smarter shopping and better earnings.
                            </p>
                        </div>
                    </footer>
                </main>
            </div>

            {/* MOBILE BOTTOM NAVIGATION */}
            <nav
                className="z-mobile-bottom-nav"
                aria-label="Dashboard quick navigation"
            >
                <button
                    type="button"
                    className={activeMenu === "Home" ? "active" : ""}
                    onClick={() => openMenu("Home")}
                >
                    <span>⌂</span>
                    <small>Home</small>
                </button>

                <button
                    type="button"
                    className={activeMenu === "Converter" ? "active" : ""}
                    onClick={() => openMenu("Converter")}
                >
                    <span>↗</span>
                    <small>Create Link</small>
                </button>

                <button
                    type="button"
                    className={activeMenu === "Stores" ? "active" : ""}
                    onClick={() => openMenu("Stores")}
                >
                    <span>▣</span>
                    <small>Stores</small>
                </button>

                <button
                    type="button"
                    className={activeMenu === "My Account" ? "active" : ""}
                    onClick={() => openMenu("My Account")}
                >
                    <span>◉</span>
                    <small>Profile</small>
                </button>
            </nav>
        </div>
    );
}
