import { Link, useNavigate } from "react-router-dom";
import HeroArtwork from "./HeroArtwork";
import discover from "../../assets/hero/discover-products.svg";
import share from "../../assets/hero/share-links.svg";
import earn from "../../assets/hero/earn-rewards.svg";
import arrow from "../../assets/hero/arrow-right.svg";
import play from "../../assets/hero/play-circle.svg";
import opportunity from "../../assets/hero/opportunity.svg";
import "./Home.css";
const features = [[discover, "Discover Products", "Explore products from ZAYLO."], [share, "Share Links", "Recommend products to your network."], [earn, "Earn Rewards", "Get rewarded on eligible purchases."]];
export default function Home() {
    const navigate = useNavigate();
    return <div className="home"><section id="home" className="connected-hero" aria-labelledby="connected-hero-title"><div className="connected-hero-shell">
        <div className="connected-hero-main"><div className="connected-hero-content">
            <p className="connected-hero-eyebrow"><img src={opportunity} alt="" width="18" height="18" aria-hidden="true" />Shopping meets opportunity</p>
            <h1 id="connected-hero-title">Shop Smarter.<br /><span>Earn More.</span></h1>
            <p className="connected-hero-description">Discover products, share affiliate links and earn rewards on eligible purchases with ZayloPe.</p>
            <div className="connected-hero-actions"><button type="button" className="connected-hero-primary" onClick={() => navigate("/register")}>Start Earning Today<img src={arrow} alt="" width="22" height="22" aria-hidden="true" /></button><Link className="connected-hero-secondary" to="/how-it-works"><img src={play} alt="" width="28" height="28" aria-hidden="true" />See How It Works</Link></div>
        </div><HeroArtwork /></div>
        <ul className="connected-hero-features" aria-label="Discover, share and earn">{features.map(([icon, title, description]) => <li key={title}><span className="connected-hero-feature-icon"><img src={icon} width="28" height="28" alt="" aria-hidden="true" /></span><div><h2>{title}</h2><p>{description}</p></div></li>)}</ul>
    </div></section></div>;
}
