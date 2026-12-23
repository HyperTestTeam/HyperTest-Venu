import { useEffect, useRef, useId, useState } from 'react';
import { Handshake, Wallet } from 'lucide-react';
import artwork from '../../assets/hero/hero-foreground-aligned.webp';

function BrandBadge({ icon: Icon, children }) {
    return <div className="hero-partner-badge"><Icon size={18} aria-hidden="true" /><span>{children}</span></div>;
}

export default function HeroArtwork() {
    const root = useRef(null);
    const layer = useRef(null);
    const id = useId().replace(/:/g, '');
    const [step, setStep] = useState('idle');
    const [rippleCycle, setRippleCycle] = useState(0);
    const busy = useRef(false);
    const timers = useRef([]);
    useEffect(() => () => timers.current.forEach(clearTimeout), []);
    const explore = () => {
        if (busy.current) return;
        busy.current = true;
        setRippleCycle(value => value + 1);
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        setStep(reduced ? 'summary' : 'shop');
        if (!reduced) {
            timers.current.push(setTimeout(() => setStep('share'), 450));
            timers.current.push(setTimeout(() => setStep('earn'), 1100));
        }
        timers.current.push(setTimeout(() => { setStep('idle'); busy.current = false; timers.current = []; }, 1900));
    };
    const descriptions = { shop: 'Shop — discover products from ZAYLO.', share: 'Share — recommend your affiliate link.', earn: 'Earn — rewards on eligible purchases.', summary: 'Shop products, share affiliate links and earn rewards on eligible purchases.', idle: '' };
    useEffect(() => {
        const el = root.current;
        const scene = layer.current;
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        const pointer = matchMedia('(hover: hover) and (pointer: fine)');
        let frame = 0;
        let visible = false;
        const reset = () => {
            cancelAnimationFrame(frame);
            for (const [key, value] of Object.entries({ '--tilt-x': '0deg', '--tilt-y': '0deg', '--lift': '0px', '--shadow-x': '0px', '--shadow-y': '0px', '--shadow-blur': '0px' })) scene.style.setProperty(key, value);
        };
        const move = event => {
            if (motion.matches || !pointer.matches || !visible) return;
            const bounds = el.getBoundingClientRect();
            const x = Math.max(-1, Math.min(1, (event.clientX - bounds.left) / bounds.width * 2 - 1));
            const y = Math.max(-1, Math.min(1, (event.clientY - bounds.top) / bounds.height * 2 - 1));
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                scene.style.setProperty('--tilt-x', `${-y * 4}deg`);
                scene.style.setProperty('--tilt-y', `${x * 4}deg`);
                scene.style.setProperty('--lift', '-3px');
                scene.style.setProperty('--shadow-x', `${-x * 3}px`);
                scene.style.setProperty('--shadow-y', '6px');
                scene.style.setProperty('--shadow-blur', '5px');
            });
        };
        const observer = new IntersectionObserver(entries => {
            visible = entries[0].isIntersecting;
            el.dataset.running = String(visible && !motion.matches);
            if (!visible) reset();
        });
        const preference = () => { el.dataset.running = String(visible && !motion.matches); reset(); };
        observer.observe(el);
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerleave', reset);
        motion.addEventListener('change', preference);
        pointer.addEventListener('change', preference);
        return () => {
            observer.disconnect(); reset();
            el.removeEventListener('pointermove', move);
            el.removeEventListener('pointerleave', reset);
            motion.removeEventListener('change', preference);
            pointer.removeEventListener('change', preference);
        };
    }, []);
    return <div className={`connected-hero-art${step !== 'idle' ? ' is-guiding' : ''}`} ref={root} data-running="false" data-step={step}>
        <div className="hero-art-stage">
            <svg className="hero-ground-effects" viewBox="48 64 922 567" aria-hidden="true"><defs>
                <radialGradient id={`${id}-ground`}><stop stopColor="#07563e" stopOpacity=".2"/><stop offset="1" stopColor="#07563e" stopOpacity="0"/></radialGradient>
                <radialGradient id={`${id}-gold`}><stop stopColor="#fff2c4" stopOpacity=".85"/><stop offset="1" stopColor="#fff2c4" stopOpacity="0"/></radialGradient>
            </defs><ellipse cx="260" cy="568" rx="225" ry="33" fill={`url(#${id}-ground)`}/><ellipse cx="690" cy="586" rx="275" ry="37" fill={`url(#${id}-ground)`}/><ellipse cx="270" cy="587" rx="160" ry="31" fill={`url(#${id}-gold)`}/><ellipse cx="730" cy="608" rx="210" ry="23" fill={`url(#${id}-gold)`}/></svg>
        <div className="hero-art-layer" ref={layer}>
            <div className="hero-art-scene">
                <img src={artwork} width="922" height="567" loading="eager" fetchPriority="high" alt="Original ZAYLO shopping cart linked by a green affiliate ribbon to ZayloPe, with golden rupee coins and illuminated platforms." />
                <svg className="hero-art-effects" viewBox="48 64 922 567" aria-hidden="true" focusable="false">
                    <defs>
                        <linearGradient id={`${id}-shine`}><stop stopColor="#fff9cc" stopOpacity="0"/><stop offset=".5" stopColor="#fff9cc" stopOpacity=".7"/><stop offset="1" stopColor="#fff9cc" stopOpacity="0"/></linearGradient>
                        <mask id={`${id}-ripple-mask`} maskUnits="userSpaceOnUse" x="365" y="354" width="108" height="108"><rect x="365" y="354" width="108" height="108" fill="white"/><circle cx="419" cy="408" r="27" fill="black"/></mask>
                        <clipPath id={`${id}-coin`}><ellipse cx="811" cy="449" rx="65" ry="80" transform="rotate(22 811 449)"/></clipPath>
                    </defs>
                    <path className="hero-ribbon-light" d="M330 334 C330 378 383 411 419 408 C510 490 616 522 752 524" fill="none" stroke="#F5D477" strokeWidth="4" strokeLinecap="round" pathLength="100" />
                    <g key={rippleCycle} mask={`url(#${id}-ripple-mask)`}>
                        <circle className="hero-link-ripple" cx="419" cy="408" r="28" fill="none" stroke="#D6A32C" strokeWidth="1.5" />
                        <circle className="hero-link-ripple hero-link-ripple-second" cx="419" cy="408" r="28" fill="none" stroke="#D6A32C" strokeWidth="1.5" strokeOpacity=".72" />
                    </g>
                    <path className="hero-shop-highlight" d="M112 495 Q258 526 419 500" fill="none" stroke="#fff2c4" strokeWidth="5" strokeLinecap="round"/>
                    <path className="hero-earn-highlight" d="M435 516 Q678 580 922 532" fill="none" stroke="#fff2c4" strokeWidth="5" strokeLinecap="round"/>
                    <g clipPath={`url(#${id}-coin)`}><rect className="hero-coin-shine" x="700" y="340" width="40" height="220" fill={`url(#${id}-shine)`} transform="rotate(22 811 449)" /></g>
                </svg>
                <button style={{ position: 'absolute' }} className="hero-link-control" type="button" onClick={explore} aria-label="Explore how it works" aria-disabled={step !== 'idle'}></button>
                <div className="hero-brand-badges">
                    <BrandBadge icon={Handshake}>Our Shopping Partner</BrandBadge>
                    <BrandBadge icon={Wallet}>Your Earning Platform</BrandBadge>
                </div>
            </div>
        </div>
        </div>
        <p className="hero-guide-description" role="status" aria-live="polite">{descriptions[step]}</p>
    </div>;
}
