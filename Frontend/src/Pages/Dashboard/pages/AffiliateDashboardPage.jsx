
import { useEffect, useLayoutEffect, useState } from 'react';
import { Link, useLocation, useOutletContext, useSearchParams } from 'react-router-dom';

import ProductDetailsDialog, {
  ProductDialog,
  DemoProductLink,
} from '../product-catalog/components/ProductDetailsDialog';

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
import NotificationsPage from '../notifications/NotificationsPage';
import ProductCatalogPage from '../product-catalog/ProductCatalogPage';
import ProfileSummaryPage from '../../MyAccount/MyAccount';
import ContestPreviewPage from '../promotions/ContestPreviewPage';
import MarketingToolsPage from '../promotions/MarketingToolsPage';
import SupportPage from '../support/SupportPage';
import TutorialsPage from '../tutorials/TutorialsPage';
import MemberRewardsPage from '../reward-store/MemberRewardsPage';

import { campaigns, campaignStatus } from '../mocks/productCatalogMockData';
import { validateStoreUrl } from '../services/productCatalogService';
import { affiliateLinkService } from '../services/affiliateLinkService';
import { affiliatePath, environment, getAuthToken } from '../DashboardCompat';

// E-commerce product API
import productAPI from '../../../Services/productAPI.js';

// Currency formatter
const money = value =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);


// Convert E-commerce API products into the format
// already used by the existing dashboard ProductCard.
const normalizeProduct = item => {
  const images = Array.isArray(item.product_images)
    ? item.product_images
    : [];

  const image =
    images[0]?.image ||
    images[0]?.image_url ||
    images[0]?.url ||
    item.images ||
    '';

  const sellingPrice = Number(
    item.flash_deal_price || item.selling_price || 0
  );

  const originalPrice = Number(item.mrp || sellingPrice);

  return {
    ...item,

    // Keep the E-commerce product ID for affiliate-link requests.
    id: String(item.product_id || item.id),
    apiId: item.id,
    productId: item.product_id,

    name: item.product_name || 'Unnamed Product',
    description: item.description || '',
    category: item.category || 'Other',
    brand: item.brand || 'Zaylo',

    price: sellingPrice,
    original: originalPrice,

    discount: Number(item.discount_percentage || 0),

    image,
    images,

    shares: Number(item.share_count || 0),

    // The API does not currently provide a commission rate.
    rate: Number(item.commission_rate || 0),

    available: Boolean(item.in_stock),
    inStock: Boolean(item.in_stock),

    eligible: Boolean(item.affiliate_enabled),
    affiliateEligible: Boolean(item.affiliate_enabled),

    isFlashDeal: Boolean(item.is_flash_deal),
    isTodayTopDeal: Boolean(item.is_today_top_deal),
    isTrending: Boolean(item.is_trending),

    priceVerified: true,
    isDemo: false,
  };
};


// Find a real product in the API catalogue.
const resolveCatalogProduct = (productId, catalog) => {
  if (!productId) return null;

  const searchId = String(productId);

  return catalog.find(product =>
    String(product.id) === searchId ||
    String(product.product_id) === searchId ||
    String(product.apiId) === searchId ||
    String(product.product_url || '').includes(searchId)
  ) || null;
};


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

  const {
    copyText,
    notify,
    notifications,
    setNotifications,
    name,
    membership,
    demoMode = false,
  } = context;

  // Keep existing dashboard demo/reward settings.
  const mockCatalogEnabled = Boolean(
    context.mockContentEnabled ?? environment.mockCatalogEnabled
  );

  const catalogMode = demoMode || mockCatalogEnabled;

  const authContext = {
    userId:
      context.userId ||
      context.email?.trim().toLowerCase() ||
      '',

    isAuthenticated: Boolean(
      context.isAuthenticated ??
      (demoMode || (getAuthToken(sessionStorage) && context.email?.trim()))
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


  // =====================================================
  // LOAD REAL PRODUCTS FROM E-COMMERCE API
  // =====================================================

  useEffect(() => {
    let active = true;

    const fetchProducts = async () => {
      try {
        setLoading(true);
        setLoadError('');

        const response = await productAPI.get('products/');

        // Supports both normal arrays and paginated responses.
        const responseData = response.data;

        const products = Array.isArray(responseData)
          ? responseData
          : Array.isArray(responseData.results)
            ? responseData.results
            : Array.isArray(responseData.products)
              ? responseData.products
              : [];

        const formattedProducts = products.map(normalizeProduct);

        if (active) {
          setCatalog(formattedProducts);
          setCatalogUnavailable(formattedProducts.length === 0);
        }

      } catch (error) {
        console.error('Product API Error:', error);

        if (active) {
          setLoadError(
            'Unable to load products. Please try again later..'
          );

          setCatalogUnavailable(true);
        }

      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchProducts();

    return () => {
      active = false;
    };
  }, []);


  // =====================================================
  // AFFILIATE AUTH CONTEXT
  // =====================================================

  useLayoutEffect(() => {
    affiliateLinkService.setAuthContext({
      userId: authContext.isAuthenticated
        ? authContext.userId
        : '',

      isAuthenticated: authContext.isAuthenticated,
      authResolved: authContext.authResolved,
      demoMode: authContext.demoMode,
    });
  }, [
    authContext.isAuthenticated,
    authContext.userId,
    authContext.authResolved,
    authContext.demoMode,
  ]);


  // =====================================================
  // SELECTED PRODUCT
  // =====================================================

  const selectedProduct = resolveCatalogProduct(
    params.get('product'),
    catalog
  );


  // =====================================================
  // SHARE PRODUCT
  // =====================================================

  const share = async (product, resolvedLink = null) => {
    const linkState =
      resolvedLink?.status === 'ready' && resolvedLink?.url
        ? resolvedLink
        : await affiliateLinkService.getOrCreateLink(
            product.id,
            {
              userId: authContext.userId,
              product,
              isAuthenticated: authContext.isAuthenticated,
              authResolved: authContext.authResolved,
              demoMode: authContext.demoMode,
            }
          );

    if (linkState.status !== 'ready' || !linkState.url) {
      notify(
        linkState.reason ||
        'Affiliate link is unavailable for this product.'
      );
      return;
    }

    const priceLine = Number.isFinite(product.price)
      ? ` — ${money(product.price)}`
      : '';

    const text = linkState.isDemo
      ? `${product.name}${priceLine}. Demo link (no live commission tracking): ${linkState.url}`
      : `${product.name}${priceLine}. ${linkState.url}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: product.name,
          text,
          url: linkState.url,
        });

        return;

      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }

    setSharing({ product, linkState });
  };


  // =====================================================
  // PRODUCT CARD
  // =====================================================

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


  // =====================================================
  // PRODUCT SECTION
  // =====================================================

  const productSection = (
    title,
    products,
    to = 'store',
    className = ''
  ) => (
    <Section
      title={title}
      to={to}
      className={`${className} ${
        title === 'Trending Zaylo products'
          ? 'zp-trending-section'
          : ''
      }`}
    >
      {products.length ? (
        <ProductCarousel
          title={title}
          products={products}
          renderCard={product =>
            card(
              product,
              to === 'most-shared',
              title === 'Trending Zaylo products'
            )
          }
        />
      ) : (
        <p className="af-empty" role="status">
          No products available in this section.
        </p>
      )}
    </Section>
  );


  // =====================================================
  // PRODUCT FILTERS
  // =====================================================

  const category = params.get('category') || 'All';
  const query = (params.get('q') || '').toLowerCase();

  let filtered = catalog.filter(product =>
    (!selectedProduct || product.id === selectedProduct.id) &&
    (category === 'All' || product.category === category) &&
    (
      product.name.toLowerCase().includes(query) ||
      product.category.toLowerCase().includes(query)
    )
  );


  // Price sorting
  if (sort === 'low') {
    filtered = [...filtered].sort(
      (a, b) => a.price - b.price
    );
  }

  if (sort === 'high') {
    filtered = [...filtered].sort(
      (a, b) => b.price - a.price
    );
  }


  // Most shared products
  if (page === 'most-shared') {
    filtered = [...filtered].sort(
      (a, b) => b.shares - a.shares
    );
  }


  // Real flash deals from E-commerce API
  if (page === 'flash-deals') {
    filtered = filtered.filter(product => product.isFlashDeal);

    if (campaignFilter !== 'All') {
      filtered = filtered.filter(product =>
        campaigns.some(campaign =>
          campaign.category === product.category &&
          campaignStatus(campaign) === campaignFilter
        )
      );
    }
  }


  // Today's top deals from E-commerce API
  if (page === 'top-deals') {
    filtered = filtered.filter(
      product => product.isTodayTopDeal
    );
  }


  // Smart affiliate: only affiliate-enabled products
  if (page === 'smart-affiliate') {
    filtered = filtered.filter(
      product => product.affiliateEligible
    );
  }


  // =====================================================
  // UPDATE FILTER
  // =====================================================

  const updateFilter = (key, value) => {
    const next = new URLSearchParams(params);

    next.delete('product');

    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }

    setParams(next);
  };


  // =====================================================
  // PRODUCT URL CONVERTER
  // =====================================================

  const convert = event => {
    event.preventDefault();
    setUrlError('');

    try {
      validateStoreUrl(url);

      const slug = new URL(url)
        .pathname
        .split('/')
        .filter(Boolean)
        .pop();

      const product = resolveCatalogProduct(slug, catalog);

      if (!product) {
        throw new Error(
          'This product was not found in the current product catalogue.'
        );
      }

      setHistory(items => [
        {
          product,
          created: new Date().toLocaleTimeString('en-IN'),
        },
        ...items,
      ].slice(0, 10));

      setPreview(product);

    } catch (error) {
      setUrlError(error.message);
    }
  };


  // =====================================================
  // DASHBOARD PAGES
  // =====================================================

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

  } else if (
    [
      'store',
      'flash-deals',
      'most-shared',
      'top-deals',
      'smart-affiliate',
    ].includes(page)
  ) {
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

  } else if (
    ['converter', 'link-shortener'].includes(page)
  ) {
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
    const rewardAccountId =
      context.email?.trim().toLowerCase();

    content = catalogMode && rewardAccountId ? (
      <MemberRewardsPage
        key={rewardAccountId}
        accountId={rewardAccountId}
      />
    ) : (
      <section className="af-empty" role="status">
        <h1>Member rewards unavailable</h1>
        <p>
          Demo member rewards are only available when
          the sample catalogue is enabled.
        </p>
        <Link to={affiliatePath('dashboard')}>
          Back to dashboard
        </Link>
      </section>
    );

  } else if (page === 'sale-calendar') {
    content = (
      <>
        <div className="af-page-heading">
          <h1>Your sharing calendar</h1>
          <p>
            Plan around sample campaigns.
            These are not actual Zaylo promotions.
          </p>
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
    content = (
      <NotificationsPage
        notifications={notifications}
        setNotifications={setNotifications}
      />
    );

  } else if (page === 'account') {
    content = (
      <ProfileSummaryPage
        context={context}
        name={name}
        membership={membership}
        demoMode={demoMode}
      />
    );

  } else if (
    ['earnings', 'activity', 'traffic-sources'].includes(page)
  ) {
    content = (
      <EarningsHistoryPage
        {...{
          page,
          channel,
          setChannel,
          period,
          setPeriod,
          demoMode,
        }}
      />
    );

  } else if (page === 'marketing-tools') {
    content = (
      <MarketingToolsPage
        catalog={catalog}
        authContext={authContext}
      />
    );

  } else if (
    ['telegram', 'instagram'].includes(page)
  ) {
    content = (
      <SocialDraftPage
        page={page}
        message={url}
        setMessage={setUrl}
        copyText={copyText}
      />
    );

  } else if (page === 'contests') {
    content = <ContestPreviewPage />;

  } else if (page === 'support') {
    content = <SupportPage />;

  } else {
    content = (
      <section className="af-empty">
        <h1>We couldn’t find that page</h1>
        <Link to={affiliatePath('dashboard')}>
          Back to discovery
        </Link>
      </section>
    );
  }


  // =====================================================
  // DASHBOARD UI
  // =====================================================

  return (
    <>
      {loading ? (
        <p role="status">Loading products…</p>
      ) : loadError ? (
        <p role="alert">{loadError}</p>
      ) : (
        content
      )}


      {/* PRODUCT DETAILS */}
      {(preview || selectedProduct) &&
        !sharing &&
        !context.modalBlocked && (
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


      {/* SHARE PRODUCT */}
      {sharing && !context.modalBlocked && (
        <ProductDialog
          title="Share a little inspiration"
          subtitle={
            sharing.linkState?.isDemo
              ? 'Choose how to share this demo product.'
              : 'Choose how to share this product.'
          }
          onClose={() => setSharing(null)}
          footer={
            <WhatsAppShareButton
              product={sharing.product}
              affiliateUrl={sharing.linkState?.url || ''}
              isDemo={Boolean(sharing.linkState?.isDemo)}
              disabled={!sharing.linkState?.url}
              label="Share on WhatsApp"
            />
          }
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
                href={`https://t.me/share/url?url=${encodeURIComponent(
                  sharing.linkState.url
                )}&text=${encodeURIComponent(
                  sharing.product.name
                )}`}
              >
                Telegram ↗
              </a>

              <button
                type="button"
                onClick={() =>
                  copyText(
                    `${sharing.product.name} — ${money(
                      sharing.product.price
                    )}. ${sharing.linkState.url}`
                  )
                }
              >
                Copy promotional message
              </button>
            </div>
          )}
        </ProductDialog>
      )}


      {/* LEARNING DIALOG */}
      {lesson && !context.modalBlocked && (
        <AffiliateDialog
          title={lesson.title}
          onClose={() => setLesson(null)}
        >
          <div className="af-guide-icon">
            <span aria-hidden="true">↗</span>
          </div>

          <p>{lesson.text}</p>

          <Link
            to={affiliatePath('converter')}
            onClick={() => {
              setLesson(null);
              notify('Open a product to create its affiliate link.');
            }}
          >
            Try the link converter →
          </Link>
        </AffiliateDialog>
      )}
    </>
  );
}
