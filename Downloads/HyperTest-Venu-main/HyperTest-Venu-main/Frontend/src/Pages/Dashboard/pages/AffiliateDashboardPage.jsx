import { useEffect, useLayoutEffect, useState } from 'react';
import { Link, useLocation, useOutletContext, useSearchParams } from 'react-router-dom';
import ProductDetailsDialog, { ProductDialog, DemoProductLink } from '../product-catalog/components/ProductDetailsDialog';
import AffiliateDialog from '../components/AffiliateDialog';
import ProductCard from '../product-catalog/components/ProductCard';
import WhatsAppShareButton from '../affiliate-links/WhatsAppShareButton';
import CampaignCalendar from '../promotions/components/CampaignCalendar';
import ProductCarousel from '../product-catalog/components/ProductCarousel';
import SectionHeader from '../components/AffiliateSectionHeader';
import AffiliateLinksPage from '../affiliate-links/AffiliateLinksPage';
import SocialDraftPage from '../affiliate-links/SocialDraftPage';
import DashboardHomePage from '../dashboard-home/DashboardHomePage';
import MyActivityPage from '../activity/MyActivityPage';
import EarningsHistoryPage from '../../MyEarnings/MyEarnings';
import NotificationsPage from '../notifications/NotificationsPage';
import ProductCatalogPage from '../product-catalog/ProductCatalogPage';
import ProfileSummaryPage from '../../MyAccount/MyAccount';
import ContestPreviewPage from '../promotions/ContestPreviewPage';
import MarketingToolsPage from '../promotions/MarketingToolsPage';
import SupportPage from '../support/SupportPage';
import TutorialsPage from '../tutorials/TutorialsPage';
import MemberRewardsPage from '../reward-store/MemberRewardsPage';
import { campaigns, campaignStatus, money, resolveCatalogProduct } from '../mocks/productCatalogMockData';
import { scoreProductMatch } from '../services/productSearchService';
import { loadCatalog, validateStoreUrl } from '../services/productCatalogService';
import { affiliateLinkService } from '../services/affiliateLinkService';
import { affiliatePath, environment, getAuthToken } from '../DashboardCompat';

function Section({ title, to, children, className = '' }) {
  return (
    <section className={`af-section ${className}`}>
      <SectionHeader title={title} to={to} />
      {children}
    </section>
  );
}

export default function AffiliateDashboardPage() {
  const context = useOutletContext();
  const { copyText, notify, notifications, setNotifications, name, membership, demoMode = false } = context;
  const mockCatalogEnabled = Boolean(context.mockContentEnabled ?? environment.mockCatalogEnabled);
  const catalogMode = demoMode || mockCatalogEnabled;
  const authContext = {
    userId: context.userId || context.email?.trim().toLowerCase() || '',
    isAuthenticated: Boolean(
      context.isAuthenticated ?? (demoMode || (getAuthToken(sessionStorage) && context.email?.trim())),
    ),
    authResolved: Boolean(context.authResolved ?? true),
    demoMode: catalogMode,
  };
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const routeSegment = location.pathname.split('/')[2] || '';
  const page = routeSegment === 'dashboard' ? '' : routeSegment;
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [catalogUnavailable, setCatalogUnavailable] = useState(false);
  const [sharing, setSharing] = useState(null);
  const [preview, setPreview] = useState(null);
  const [lesson, setLesson] = useState(null);
  const [sort, setSort] = useState('featured');
  const [url, setUrl] = useState('');
  const [urlError, setUrlError] = useState('');
  const [history, setHistory] = useState([]);
  const [channel, setChannel] = useState('all');
  const [period, setPeriod] = useState('all');
  const [campaignFilter, setCampaignFilter] = useState('All');

  useEffect(() => {
    let active = true;
    setLoading(Boolean(catalogMode));
    loadCatalog({ demoMode, mockMode: mockCatalogEnabled })
      .then(data => {
        if (active) {
          setCatalog(data);
          setLoading(false);
          setCatalogUnavailable(!catalogMode && data.length === 0);
        }
      })
      .catch(() => {
        if (active) {
          setLoadError('The catalog could not be loaded. Please refresh to retry.');
          setLoading(false);
          setCatalogUnavailable(!catalogMode);
        }
      });

    return () => {
      active = false;
    };
  }, [demoMode, catalogMode, mockCatalogEnabled]);

  useLayoutEffect(() => {
    affiliateLinkService.setAuthContext({
      userId: authContext.isAuthenticated ? authContext.userId : '',
      isAuthenticated: authContext.isAuthenticated,
      authResolved: authContext.authResolved,
      demoMode: authContext.demoMode,
    });
  }, [authContext.isAuthenticated, authContext.userId, authContext.authResolved, authContext.demoMode]);

  const selectedProduct = resolveCatalogProduct(params.get('product'), catalog);
  const share = async (product, resolvedLink = null) => {
    const linkState = resolvedLink?.status === 'ready' && resolvedLink?.url
      ? resolvedLink
      : await affiliateLinkService.getOrCreateLink(product.id, {
          userId: authContext.userId,
          product,
          isAuthenticated: authContext.isAuthenticated,
          authResolved: authContext.authResolved,
          demoMode: authContext.demoMode,
        });

    if (linkState.status !== 'ready' || !linkState.url) {
      notify(linkState.reason || 'Affiliate link is unavailable for this product.');
      return;
    }

    const priceLine = Number.isFinite(product.price)
      ? product.priceVerified === true
        ? ` — ${money(product.price)}`
        : ` — Sample price ${money(product.price)}`
      : '';
    const text = linkState.isDemo
      ? `${product.name}${priceLine}. Demo link (no live commission tracking): ${linkState.url}`
      : `${product.name}${priceLine}. ${linkState.url}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, text, url: linkState.url });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    setSharing({ product, linkState });
  };
  const card = (product, popular = false, compact = false) => (
    <ProductCard
      key={product.id}
      product={product}
      authContext={authContext}
      onShare={share}
      onPreview={setPreview}
      popular={popular}
      compact={compact}
    />
  );
  const productSection = (title, products, to = 'store', className = '') => (
    <Section title={title} to={to} className={`${className} ${title === 'Trending Zaylo products' ? 'zp-trending-section' : ''}`}>
      {products.length ? (
        <ProductCarousel
          title={title}
          products={products}
          renderCard={product => card(
            product,
            to === 'most-shared',
            title === 'Trending Zaylo products',
          )}
        />
      ) : !catalogMode ? (
        <p className="af-empty" role="status">This catalogue service is not connected yet.</p>
      ) : null}
    </Section>
  );
  const category = params.get('category') || 'All';
  const query = (params.get('q') || '').toLowerCase();
  let filtered = catalog.filter(product =>
    (!selectedProduct || product.id === selectedProduct.id)
    && (category === 'All' || product.category === category)
    && (!query || scoreProductMatch(product, query) > 0),
  );
  if (sort === 'low') filtered = [...filtered].sort((a, b) => a.price - b.price);
  if (sort === 'high') filtered = [...filtered].sort((a, b) => b.rate - a.rate);
  if (page === 'most-shared') filtered = [...filtered].sort((a, b) => b.shares - a.shares);
  if (page === 'flash-deals' && campaignFilter !== 'All') {
    filtered = filtered.filter(product => campaigns.some(campaign =>
      campaign.category === product.category && campaignStatus(campaign) === campaignFilter,
    ));
  }
  const updateFilter = (key, value) => {
    const next = new URLSearchParams(params);
    next.delete('product');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  };
  const convert = event => {
    event.preventDefault();
    setUrlError('');
    try {
      validateStoreUrl(url);
      const slug = new URL(url).pathname.split('/').filter(Boolean).pop();
      const product = resolveCatalogProduct(slug, catalog);
      if (!product) {
        throw new Error('This product is not in the demonstration catalog. Choose a sample product to preview sharing.');
      }
      setHistory(items => [
        { product, created: new Date().toLocaleTimeString('en-IN') },
        ...items,
      ].slice(0, 10));
      setPreview(product);
    } catch (error) {
      setUrlError(error.message);
    }
  };

  let content;
  if (!page) {
    content = (
      <DashboardHomePage
        catalog={catalog}
        rewardAccountId={context.email?.trim().toLowerCase()}
        modalBlocked={context.modalBlocked}
        productSection={productSection}
        mockContentEnabled={catalogMode}
        catalogUnavailable={catalogUnavailable}
      />
    );
  } else if (['store', 'flash-deals', 'most-shared', 'top-deals', 'smart-affiliate'].includes(page)) {
    content = (
      <ProductCatalogPage
        {...{
          page,
          catalog,
          filtered,
          selectedProduct,
          params,
          sort,
          setSort,
          campaignFilter,
          setCampaignFilter,
          updateFilter,
          setParams,
          card,
        }}
      />
    );
  } else if (['converter', 'link-shortener'].includes(page)) {
    content = (
      <AffiliateLinksPage
        {...{
          page,
          catalog,
          url,
          setUrl,
          urlError,
          convert,
          setHistory,
          setPreview,
          onShare: share,
          history,
          authContext,
        }}
      />
    );
  } else if (page === 'member-rewards') {
    const rewardAccountId = context.email?.trim().toLowerCase();
    content = catalogMode && rewardAccountId ? (
      <MemberRewardsPage key={rewardAccountId} accountId={rewardAccountId} />
    ) : (
      <section className="af-empty" role="status">
        <h1>Member rewards unavailable</h1>
        <p>Demo member rewards are only available when the sample catalog is enabled.</p>
        <Link to={affiliatePath('dashboard')}>Back to dashboard</Link>
      </section>
    );
  } else if (page === 'sale-calendar') {
    content = (
      <>
        <div className="af-page-heading">
          <h1>Your sharing calendar</h1>
          <p>Plan around sample campaigns. These are not actual Zaylo promotions.</p>
        </div>
        <CampaignCalendar />
      </>
    );
  } else if (page === 'learning') {
    content = (
      <TutorialsPage
        onSelectLesson={setLesson}
        onReplayIntroduction={context.replayIntroduction}
      />
    );
  } else if (page === 'notifications') {
    content = <NotificationsPage notifications={notifications} setNotifications={setNotifications} />;
  } else if (page === 'account') {
    content = <ProfileSummaryPage context={context} name={name} membership={membership} demoMode={demoMode} />;
  } else if (page === 'activity') {
    content = (
      <MyActivityPage
        {...{ channel, setChannel, period, setPeriod, history, demoMode }}
      />
    );
  } else if (['earnings', 'traffic-sources'].includes(page)) {
    content = (
      <EarningsHistoryPage
        {...{ page, channel, setChannel, period, setPeriod, demoMode }}
      />
    );
  } else if (page === 'marketing-tools') {
    content = <MarketingToolsPage catalog={catalog} authContext={authContext} />;
  } else if (['telegram', 'instagram'].includes(page)) {
    content = <SocialDraftPage page={page} message={url} setMessage={setUrl} copyText={copyText} />;
  } else if (page === 'contests') {
    content = <ContestPreviewPage />;
  } else if (page === 'support') {
    content = <SupportPage />;
  } else {
    content = (
      <section className="af-empty">
        <h1>We couldn’t find that page</h1>
        <Link to={affiliatePath('dashboard')}>Back to discovery</Link>
      </section>
    );
  }

  return (
    <>
      {loading
        ? <p role="status">Loading sample catalog…</p>
        : loadError
          ? <p role="alert">{loadError}</p>
          : content}
      {(preview || selectedProduct) && !sharing && !context.modalBlocked && (
        <ProductDetailsDialog
          product={preview || selectedProduct}
          authContext={authContext}
          onShare={share}
          onClose={() => {
            setPreview(null);
            if (selectedProduct) {
              const next = new URLSearchParams(params);
              next.delete('product');
              setParams(next, { replace: true });
            }
          }}
        />
      )}
      {sharing && !context.modalBlocked && (
        <ProductDialog
          title="Share a little inspiration"
          subtitle={sharing.linkState?.isDemo ? 'Choose how to share this demo product.' : 'Choose how to share this product.'}
          onClose={() => setSharing(null)}
          footer={(
            <WhatsAppShareButton
              product={sharing.product}
              affiliateUrl={sharing.linkState?.url || ''}
              isDemo={Boolean(sharing.linkState?.isDemo)}
              disabled={!sharing.linkState?.url}
              label="Share on WhatsApp"
            />
          )}
        >
          <p>{sharing.product.name}</p>
          <p>
            {sharing.linkState?.isDemo
              ? 'Demonstration link · no live commission tracking.'
              : 'Share your affiliate link across channels.'}
          </p>
          <DemoProductLink
            key={`${authContext.userId || 'guest'}::${sharing.product.id}`}
            product={sharing.product}
            linkState={sharing.linkState}
            userId={authContext.userId}
          />
          {sharing.linkState?.url && (
            <div className="af-chips">
              <a
                target="_blank"
                rel="noopener noreferrer"
                href={`https://t.me/share/url?url=${encodeURIComponent(sharing.linkState.url)}&text=${encodeURIComponent(
                  sharing.linkState.isDemo
                    ? `Demo product: ${sharing.product.name}. No commission tracking.`
                    : sharing.product.name,
                )}`}
              >
                Telegram ↗
              </a>
              <button
                type="button"
                onClick={() => copyText(
                  sharing.linkState.isDemo
                    ? `Demo product: ${sharing.product.name} — ${money(sharing.product.price)}. No live commission tracking. ${sharing.linkState.url}`
                    : `${sharing.product.name} — ${money(sharing.product.price)}. ${sharing.linkState.url}`,
                )}
              >
                Copy promotional message
              </button>
            </div>
          )}
        </ProductDialog>
      )}
      {lesson && !context.modalBlocked && (
        <AffiliateDialog title={lesson.title} onClose={() => setLesson(null)}>
          <div className="af-guide-icon"><span aria-hidden="true">↗</span></div>
          <p>{lesson.text}</p>
          <Link
            to={affiliatePath('converter')}
            onClick={() => {
              setLesson(null);
              notify('Try a sample product to preview link sharing.');
            }}
          >
            Try the link converter →
          </Link>
        </AffiliateDialog>
      )}
    </>
  );
}
