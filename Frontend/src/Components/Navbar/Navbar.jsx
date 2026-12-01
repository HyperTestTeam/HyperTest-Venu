
import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./Navbar.css";

export default function Navbar() {
    const navigate = useNavigate();

    const [menuOpen, setMenuOpen] = useState(false);
    const navbarRef = useRef(null);

    const closeMenu = () => {
        setMenuOpen(false);
    };

    const toggleMenu = () => {
        setMenuOpen((previousState) => !previousState);
    };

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

        return () => {
            document.removeEventListener("keydown", handleEscape);
        };
    }, []);

    return (
        <nav className="navbar" ref={navbarRef}>

            {/* LOGO */}
            <Link to="/" className="brand" onClick={closeMenu}>
                <span className="brand-icon">Z</span>

                <span>
                    Zaylo<span className="brand-green">Pe</span>
                </span>
            </Link>

            {/* HAMBURGER ICON */}
            <button
                type="button"
                className={`menu-toggle ${menuOpen ? "active" : ""}`}
                onClick={toggleMenu}
                aria-label="Toggle navigation menu"
                aria-expanded={menuOpen}
            >
                <span></span>
                <span></span>
                <span></span>
            </button>

            {/* NAVIGATION LINKS */}
            <div className={`nav-links ${menuOpen ? "show-menu" : ""}`}>

                <Link to="/about" onClick={closeMenu}>
                    About Us
                </Link>

                <Link to="/how-it-works" onClick={closeMenu}>
                    How It Works?
                </Link>

                <button
                    type="button"
                    className="register-nav-btn"
                    onClick={() => {
                        closeMenu();
                        navigate("/register");
                    }}
                >
                    Register
                </button>

                <button
                    type="button"
                    className="login-nav-btn"
                    onClick={() => {
                        closeMenu();
                        navigate("/login");
                    }}
                >
                    Login / Sign In
                </button>

            </div>

        </nav>
    );
}
