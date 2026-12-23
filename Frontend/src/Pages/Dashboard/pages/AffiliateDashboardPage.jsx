import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Link, useLocation, useOutletContext, useSearchParams } from 'react-router-dom';
import ProductDetailsDialog, {
  ProductDialog,
  DemoProductLink,
} from '../product-catalog/components/ProductDetailsDialog';
import AffiliateDialog from '../components/AffiliateDialog';
import ProductCard from '../product-catalog/components/ProductCard';
import WhatsAppShareButton from '../affiliate-links/WhatsAppShareButton';
import ProductCarousel from '../product-catalog/components/ProductCarousel';
import SectionHeader from '../components/AffiliateSectionHeader';
import SectionSkeleton from '../../../Components/Loading/SectionSkeleton';
const DashboardHomePage = lazy(() => import('../dashboard-home/DashboardHomePage'));

const CampaignCalendar = lazy(() => import('../promotions/components/CampaignCalendar'));
const AffiliateLinksPage = lazy(() => import('../affiliate-links/AffiliateLinksPage'));
const SocialDraftPage = lazy(() => import('../affiliate-links/SocialDraftPage'));
const MyActivityPage = lazy(() => import('../activity/MyActivityPage'));
const EarningsHistoryPage = lazy(() => import('../../MyEarnings/MyEarnings'));
const NotificationsPage = lazy(() => import('../notifications/NotificationsPage'));
const ProductCatalogPage = lazy(() => import('../product-catalog/ProductCatalogPage'));
const ProfileSummaryPage = lazy(() => import('../../MyAccount/MyAccount'));
const ContestPreviewPage = lazy(() => import('../promotions/ContestPreviewPage'));
const MarketingToolsPage = lazy(() => import('../promotions/MarketingToolsPage'));
const SupportPage = lazy(() => import('../support/SupportPage'));
const TutorialsPage = lazy(() => import('../tutorials/TutorialsPage'));
const MemberRewardsPage = lazy(() => import('../reward-store/MemberRewardsPage'));
import { productMoney as money } from '../product-catalog/components/productPresentation';
import {
  deriveHomeSections,
  validateStoreUrl,
  resolveCatalogProduct,
} from '../services/productCatalogService';
import { selectStoreProducts } from '../product-catalog/storeFilterHelpers';
import { getProductCollectionDestination, isStoreCollectionParam, resolveStoreCollection } from '../product-catalog/productCollectionNavigation';
import { useProductCatalog } from '../services/useProductCatalog';
import ProductCardSkeleton, { CollectionLoadingNotice } from '../product-catalog/components/ProductCardSkeleton';
import CollectionComingSoon from '../product-catalog/components/CollectionComingSoon';
import { affiliateLinkService } from '../services/affiliateLinkService';
import { affiliatePath, environment, getAuthToken } from '../DashboardCompat';
function Section({ title, to, disableViewAll = false, collection = '', children, className = '' }) {
  return (
    <section className={`af-section ${className}`}>
      <SectionHeader title={title} to={to} disableViewAll={disableViewAll} collection={collection} />
      {children}
    </section>
  );
}
export default function AffiliateDashboardPage() {
  const context = useOutletContext();
  const {
    copyText,
    notify,
    name,
    membership,
    demoMode = false,
  } = context;
  // Keep existing dashboard demo/reward settings.
  const mockCatalogEnabled = Boolean(
    context.mockContentEnabled ?? environment.mockCatalogEnabled
  );
  const catalogMode = demoMode || mockCatalogEnabled;
  const memberRewardsDemoMode = Boolean(
    demoMode || (context.memberRewardsDemoEnabled ?? environment.memberRewardsDemoEnabled)
  );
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
    demoMode,
  };
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const routeSegment = location.pathname.split('/')[2] || '';
  const page = routeSegment === 'dashboard' ? '' : routeSegment;
  const rawCollection = page === 'store' ? params.get('collection') : null;
  const listingPage = page === 'store' ? resolveStoreCollection(rawCollection) : page;
  useEffect(() => {
    if (page !== 'store' || !rawCollection || (rawCollection !== 'all' && isStoreCollectionParam(rawCollection))) return;
    const next = new URLSearchParams(params);
    next.delete('collection');
    next.delete('page');
    setParams(next, { replace: true });
  }, [page, params, rawCollection, setParams]);
  const productPages = ['store', 'flash-deals', 'most-shared', 'top-deals', 'smart-affiliate', 'activity', 'converter', 'link-shortener', 'marketing-tools'];
  const catalogState = useProductCatalog(!page || productPages.includes(page));
  const { catalog, loading } = catalogState;
  const [sharing, setSharing] = useState(null);
  const [preview, setPreview] = useState(null);
  const [lesson, setLesson] = useState(null);
  const sort = params.get('sort') || 'featured';
  const setSort = value => updateFilter('sort', value);
  const [url, setUrl] = useState('');
  const [urlError, setUrlError] = useState('');
  const [history, setHistory] = useState([]);
  const [channel, setChannel] = useState('all');
  const [period, setPeriod] = useState('all');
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
  const card = (product, popular = false, compact = false, showPromotionalBadge = true) => (
    <ProductCard
      key={product.id}
      product={product}
      authContext={authContext}
      onShare={share}
      onPreview={setPreview}
      popular={popular}
      compact={compact}
      showPromotionalBadge={showPromotionalBadge}
    />
  );
  const homeSections = useMemo(() => deriveHomeSections(catalog), [catalog]);
  const productSection = (title, products, to = 'store', className = '', collectionKey = to) => {
    const compact = title === 'Trending Zaylo products';
    const isInitialLoading = loading && !catalogState.hasLoaded && !products.length;
    const isError = Boolean(catalogState.error) && !products.length;
    const isEmpty = !isInitialLoading && !isError && !products.length;
    const sectionTo = getProductCollectionDestination(collectionKey || to);

    return (
      <Section
        title={title}
        to={sectionTo}
        collection={collectionKey}
        className={`${className} ${compact ? 'zp-trending-section' : ''}`}
      >
        {isInitialLoading ? (
          <div className="zp-loading-wrap" aria-busy="true">
            <CollectionLoadingNotice collection={collectionKey} />
            <div className="zp-pcarousel-track">
              {[0, 1, 2, 3].map(i => <ProductCardSkeleton key={i} compact={compact} />)}
            </div>
          </div>
        ) : isError ? (
          <div className="zp-collection-state">
            <CollectionComingSoon
              collection={collectionKey}
              variant="error"
              errorMessage={catalogState.error}
              onRetry={catalogState.retry}
            />
          </div>
        ) : isEmpty ? (
          <div className="zp-empty-promo">
            <CollectionComingSoon collection={collectionKey} variant="empty" />
          </div>
        ) : (
          <ProductCarousel
            title={title}
            products={products}
            renderCard={product => card(product, to === 'most-shared', compact, false)}
          />
        )}
      </Section>
    );
  };
  const filtered = useMemo(() => selectStoreProducts(catalog, {
    page: listingPage,
    filters: Object.fromEntries(params),
    query: params.get('q') || '',
    selectedProduct,
    sort,
  }), [catalog, listingPage, params, selectedProduct, sort]);
  // =====================================================
  // UPDATE FILTER
  // =====================================================
  const updateFilter = (key, value) => {
    const next = new URLSearchParams(params);
    next.delete('product');
    if (key !== 'page') next.delete('page');
    if (key === 'category') next.delete('subcategory');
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
        sections={homeSections}
        rewardAccountId={context.email?.trim().toLowerCase()}
        modalBlocked={context.modalBlocked}
        productSection={productSection}
        mockContentEnabled={catalogMode}
        memberRewardsDemoEnabled={memberRewardsDemoMode}
        catalogState={catalogState}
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
          page: listingPage,
          catalog,
          catalogState,
          filtered,
          selectedProduct,
          params,
          sort,
          setSort,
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
    content = memberRewardsDemoMode && rewardAccountId ? (
      <MemberRewardsPage
        key={rewardAccountId}
        accountId={rewardAccountId}
      />
    ) : (
      <section className="af-empty" role="status">
        <h1>Member rewards unavailable</h1>
        <p>
          Demo member rewards are only available when
          the demo presentation mode is enabled.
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
      <NotificationsPage />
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
  } else if (page === 'activity') {
    content = (
      <MyActivityPage
        period={period}
        setPeriod={setPeriod}
        catalog={catalog}
        authContext={authContext}
        demoMode={demoMode}
      />
    );
  } else if (
    ['earnings', 'traffic-sources'].includes(page)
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
      <Suspense fallback={<SectionSkeleton kind={page === 'notifications' ? 'notifications' : page === 'earnings' ? 'summary' : page === 'learning' ? 'learning' : 'cards'} label="Loading page" />}>
        {content}
      </Suspense>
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
