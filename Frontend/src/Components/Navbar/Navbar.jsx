
import { useState } from "react";
import "./Navbar.css";
import { Link, useNavigate } from "react-router-dom";

export default function Navbar() {
    const navigate = useNavigate();
    const [menuOpen, setMenuOpen] = useState(false);

    const closeMenu = () => {
        setMenuOpen(false);
    };

    return (
        <nav className="navbar">

            {/* LOGO */}
            <Link to="/" className="brand" onClick={closeMenu}>
                <span className="brand-icon">Z</span>
                <span>
                    Zaylo<span className="brand-green">Pe</span>
                </span>
            </Link>

            {/* HAMBURGER ICON */}
            <button
                className={`menu-toggle ${menuOpen ? "active" : ""}`}
                onClick={() => setMenuOpen(!menuOpen)}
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
                    className="register-nav-btn"
                    onClick={() => {
                        closeMenu();
                        navigate("/register");
                    }}
                >
                    Register
                </button>

                <button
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
