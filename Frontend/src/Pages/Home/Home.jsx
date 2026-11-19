
import "./Home.css";
import heroArt from "../../assets/zaylope-hero-art.png";
import { useNavigate } from "react-router-dom";

const Home = () => {
    const navigate = useNavigate();

    return (
        <div className="home">
            <section className="hero">

                {/* Full Hero Image */}
                <img
                    src={heroArt}
                    alt="ZAYLOPE Affiliate Marketing"
                    className="hero-background"
                />

                {/* Home Page Information */}
                <div className="hero-content">

                    <h1>
                        Join ZayloPe
                        <br />
                        Affiliate Marketing Platform
                        <br />
                        & Earn Upto
                        <br />
                        Rs. 50,000+ Every Month!
                    </h1>

                    <p>
                        Earn from Home, It's simple, Share
                        <br />
                        Deals & Offers on WhatsApp,
                        <br />
                        Facebook, Telegram & more!
                    </p>

                    <button
                        className="login-btn"
                        onClick={() => navigate("/login")}
                    >
                        Login / Signup
                    </button>

                </div>

            </section>
        </div>
    );
};

export default Home;
