import "./Navbar.css";
import { Link, useNavigate } from "react-router-dom";

export default function Navbar() {
    const navigate = useNavigate();

    return (
        <nav className="navbar">

            <Link to="/" className="brand">
                <span className="brand-icon">Z</span>
                <span>
                    Zaylo<span className="brand-green">Pe</span>
                </span>
            </Link>

            <div className="nav-links">

                <Link to="/about">About Us</Link>

                <Link to="/how-it-works">How It Works?</Link>

                <button
                    className="register-nav-btn"
                    onClick={() => navigate("/register")}
                >
                    Register
                </button>

                <button
                    className="login-nav-btn"
                    onClick={() => navigate("/login")}
                >
                    Login / Signup
                </button>

            </div>

        </nav>
    );
}