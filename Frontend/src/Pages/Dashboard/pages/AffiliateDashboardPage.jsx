import { useEffect, useState } from 'react';
import { Link, useLocation, useOutletContext, useSearchParams } from 'react-router-dom';
import { Copy } from 'lucide-react';
import AffiliateDialog from '../components/AffiliateDialog';
import ProductCard from '../product-catalog/components/ProductCard';
import WhatsAppShareButton from '../affiliate-links/WhatsAppShareButton';
import CampaignCalendar from '../promotions/components/CampaignCalendar';
import ProductCarousel from '../product-catalog/components/ProductCarousel';
import SectionHeader from '../components/AffiliateSectionHeader';
import AffiliateLinksPage from '../affiliate-links/AffiliateLinksPage';
import SocialDraftPage from '../affiliate-links/SocialDraftPage';
import DashboardHomePage from '../dashboard-home/DashboardHomePage';
import EarningsHistoryPage from '../../MyEarnings/MyEarnings';
//import EarningsHistoryPage from '../earnings/EarningsHistoryPage';
import NotificationsPage from '../notifications/NotificationsPage';
import ProductCatalogPage from '../product-catalog/ProductCatalogPage';
import ProfileSummaryPage from '../profile/ProfileSummaryPage';
import ContestPreviewPage from '../promotions/ContestPreviewPage';
import MarketingToolsPage from '../promotions/MarketingToolsPage';
import SupportPage from '../support/SupportPage';
import TutorialsPage from '../tutorials/TutorialsPage';
import { campaigns, campaignStatus, money } from '../mocks/productCatalogMockData';
import { demoLink, loadCatalog, validateStoreUrl } from '../services/productCatalogService';
import { affiliatePath, environment } from '../DashboardCompat';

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

  const selectedProduct = catalog.find(product => product.id === params.get('product'));
  const share = async product => {
    const text = `${product.name} — ${money(product.price)}. Demonstration only: this link does not track commissions. ${demoLink(product)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, text, url: demoLink(product) });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    setSharing(product);
  };
  const copy = product => copyText(demoLink(product));
  const card = (product, popular = false) => (
    <ProductCard
      key={product.id}
      product={product}
      onShare={share}
      onPreview={setPreview}
      copy={copy}
      popular={popular}
    />
  );
  const productSection = (title, products, to = 'store', className = '') => (
    <Section title={title} to={to} className={className}>
      {products.length ? (
        <ProductCarousel
          title={title}
          products={products}
          renderCard={product => card(product, to === 'most-shared')}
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
    && (product.name.toLowerCase().includes(query) || product.category.toLowerCase().includes(query)),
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
      const product = catalog.find(item => item.id === slug);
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
          copy,
          history,
        }}
      />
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
  } else if (['earnings', 'activity', 'traffic-sources'].includes(page)) {
    content = (
      <EarningsHistoryPage
        {...{ page, channel, setChannel, period, setPeriod, demoMode }}
      />
    );
  } else if (page === 'marketing-tools') {
    content = <MarketingToolsPage catalog={catalog} copyText={copyText} demoLink={demoLink} />;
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
        <AffiliateDialog
          title={(preview || selectedProduct).name}
          onClose={() => {
            setPreview(null);
            if (selectedProduct) {
              const next = new URLSearchParams(params);
              next.delete('product');
              setParams(next, { replace: true });
            }
          }}
        >
          {(() => {
            const product = preview || selectedProduct;
            return (
              <>
                <img
                  className="af-preview-image"
                  src={`/affiliate/products/${product.id}.svg`}
                  alt={product.name}
                  width="260"
                  height="260"
                />
                <p>{product.category} · Original demonstration product</p>
                <h3>{money(product.price)} · Sample commission {product.rate}%</h3>
                <p>No live inventory or commission tracking is connected.</p>
                <label htmlFor="af-demo-link">Demo link preview</label>
                <input
                  id="af-demo-link"
                  readOnly
                  value={demoLink(product)}
                  onFocus={event => event.target.select()}
                />
                <div className="af-share-row">
                  <WhatsAppShareButton product={product} />
                  <button onClick={() => copy(product)}><Copy size={16} /> Copy demo link</button>
                  <button
                    className="af-primary"
                    onClick={() => {
                      setPreview(null);
                      setSharing(product);
                    }}
                  >
                    Share options
                  </button>
                </div>
              </>
            );
          })()}
        </AffiliateDialog>
      )}
      {sharing && !context.modalBlocked && (
        <AffiliateDialog title="Share a little inspiration" onClose={() => setSharing(null)}>
          <p>{sharing.name}</p>
          <p>Demonstration link · no live commission tracking.</p>
          <input
            aria-label="Share link preview"
            value={demoLink(sharing)}
            readOnly
            onFocus={event => event.target.select()}
          />
          <div className="af-chips">
            <WhatsAppShareButton product={sharing} />
            <a
              target="_blank"
              rel="noopener noreferrer"
              href={`https://t.me/share/url?url=${encodeURIComponent(demoLink(sharing))}&text=${encodeURIComponent(`Demo product: ${sharing.name}. No commission tracking.`)}`}
            >
              Telegram ↗
            </a>
            <button onClick={() => copy(sharing)}>Copy link</button>
            <button onClick={() => copyText(`Demo product: ${sharing.name} — ${money(sharing.price)}. No live commission tracking. ${demoLink(sharing)}`)}>
              Copy promotional message
            </button>
          </div>
        </AffiliateDialog>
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
