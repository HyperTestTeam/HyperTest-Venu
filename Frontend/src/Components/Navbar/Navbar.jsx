import useLandingNavigation from "./useLandingNavigation";
import BrandLogo from '../BrandLogo/BrandLogo';
import JoinZayloPeLabel from '../JoinZayloPeLabel';
import { LogIn } from 'lucide-react';
import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import "./Navbar.css";

const NAV_ITEMS = [
    { to: "/", label: "Home", end: true },
    { to: "/about", label: "About Us", end: false },
    { to: "/how-it-works", label: "How It Works", end: false },
    { to: "/membership", label: "Membership", end: true },
];

export default function Navbar() {
    const navigate = useNavigate();
    const location = useLocation();

    const [openPath, setOpenPath] = useState(null);
    const navbarRef = useRef(null);
    const dotRef = useRef(null);
    const itemRefs = useRef([]);

    const menuOpen = openPath === location.pathname;

    const closeMenu = () => {
        setOpenPath(null);
    };

    const toggleMenu = () => {
        setOpenPath((prev) =>
            prev === location.pathname ? null : location.pathname
        );
    };

    useLandingNavigation(location, navbarRef);
    const activeIndex = NAV_ITEMS.findIndex((item) =>
        item.end
            ? location.pathname === item.to
            : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
    );

    const syncActiveDot = useCallback((index) => {
        const dot = dotRef.current;
        const target = itemRefs.current[index];
        if (!dot || !target) {
            if (dot) dot.style.opacity = "0";
            return;
        }

        const centerX = target.offsetLeft + target.offsetWidth / 2;
        dot.style.opacity = "1";
        dot.style.transform = `translateX(${centerX}px)`;
    }, []);

    // Sync sliding active dot on mount, route change, and resize
    useEffect(() => {
        syncActiveDot(activeIndex);

        const handleResize = () => {
            if (window.innerWidth > 1080) {
                closeMenu();
            }
            syncActiveDot(activeIndex);
        };

        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, [activeIndex, syncActiveDot]);

    // Close menu when clicking outside the navbar
    useEffect(() => {
        const handleOutsideClick = (event) => {
            if (
                navbarRef.current &&
                !navbarRef.current.contains(event.target)
            ) {
                closeMenu();
            }
        };

        document.addEventListener("mousedown", handleOutsideClick);
        document.addEventListener("touchstart", handleOutsideClick);

        return () => {
            document.removeEventListener("mousedown", handleOutsideClick);
            document.removeEventListener("touchstart", handleOutsideClick);
        };
    }, []);

    // Close menu when pressing Escape
    useEffect(() => {
        const handleEscape = (event) => {
            if (event.key === "Escape") {
                closeMenu();
            }
        };

        document.addEventListener("keydown", handleEscape);
        return () => document.removeEventListener("keydown", handleEscape);
    }, []);

    return (
        <header className="navbar-wrapper" ref={navbarRef}>
            <nav className="navbar" aria-label="Main navigation">
                {/* LOGO (static, no animation) */}
                <BrandLogo onClick={closeMenu} />

                {/* HAMBURGER ICON */}
                <button
                    type="button"
                    className={`menu-toggle ${menuOpen ? "active" : ""}`}
                    onClick={toggleMenu}
                    aria-label="Toggle navigation menu"
                    aria-expanded={menuOpen}
                    aria-controls="primary-navigation"
                >
                    <span></span>
                    <span></span>
                    <span></span>
                </button>

                {/* NAVIGATION LINKS (PillNav) */}
                <div
                    id="primary-navigation"
                    className={`nav-links ${menuOpen ? "show-menu" : ""}`}
                >
                    <div className="nav-menu-group">
                        <span
                            ref={dotRef}
                            className="pill-active-dot"
                            aria-hidden="true"
                        />

                        {NAV_ITEMS.map((item, index) => (
                            <Link
                                key={item.to}
                                to={item.to}
                                ref={(el) => {
                                    itemRefs.current[index] = el;
                                }}
                                aria-current={activeIndex === index ? "page" : undefined}
                                className={`nav-link pill-nav-item${activeIndex === index ? " active-nav-link" : ""}`}
                                onClick={(event) => {
                                    closeMenu();
                                    if (index === 0 && location.pathname === "/") {
                                        event.preventDefault();
                                        navigate("/");
                                        window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
                                    }
                                }}
                            >
                                <span className="pill-circle" aria-hidden="true" />
                                <span className="pill-label-stack">
                                    <span className="pill-label-default">
                                        {item.label}
                                    </span>
                                    <span
                                        className="pill-label-hover"
                                        aria-hidden="true"
                                    >
                                        {item.label}
                                    </span>
                                </span>
                            </Link>
                        ))}
                    </div>

                    <div className="nav-actions">
                        <button
                            type="button"
                            className="register-nav-btn join-zaylope-action"
                            onClick={() => {
                                closeMenu();
                                navigate("/register");
                            }}
                        >
                            <JoinZayloPeLabel />
                        </button>

                        <button
                            type="button"
                            className="login-nav-btn"
                            onClick={() => {
                                closeMenu();
                                navigate("/login");
                            }}
                        >
                            <LogIn className="login-nav-icon" size={18} strokeWidth={2.5} aria-hidden="true" />
                            <span>Log in</span>
                        </button>
                    </div>
                </div>
            </nav>
        </header>
    );
}
