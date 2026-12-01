import { Component } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { PageTransition } from '../../motion';
import Navbar from '../Navbar/Navbar';
import Footer from '../Footer/Footer';
import './PublicLayout.css';

export function PageLoading() {
  return <div className="public-state" role="status"><span className="public-loading" aria-hidden="true" />Loading page…</div>;
}
export class PageErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <main className="public-state"><h1>This page couldn’t load.</h1><p>Please reload to try again. Your saved session has not been cleared.</p><button className="zp-button zp-primary" onClick={() => window.location.reload()}>Reload page</button><a href="/" className="zp-button zp-secondary">Return home</a></main>;
    return this.props.children;
  }
}
export function NotFound() {
  return <main className="public-state"><h1>Let’s find your next step.</h1><p>This address doesn’t match an available page.</p><Link className="zp-button zp-primary" to="/">Return home</Link><Link className="zp-button zp-secondary" to="/membership">Explore membership</Link></main>;
}
export default function PublicLayout() {
  const { pathname } = useLocation();
  return <div className="public-layout"><a className="public-skip" href="#public-content">Skip to content</a><Navbar /><div id="public-content" tabIndex="-1"><PageErrorBoundary key={pathname}><PageTransition routeKey={pathname}><Outlet /></PageTransition></PageErrorBoundary></div><Footer /></div>;
}
export { default as RouteMetadata } from '../../seo/SEOHead';



