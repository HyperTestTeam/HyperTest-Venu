import { Suspense, lazy } from 'react';
import CampaignCalendar from '../promotions/components/CampaignCalendar';
import PromotionCarousel from '../promotions/components/PromotionCarousel';
import TutorialCarousel from '../tutorials/components/TutorialCarousel';
import MemberRewardStore from '../reward-store/MemberRewardStore';
import { DASHBOARD_SECTION_PRODUCT_IDS, getProductsByIds } from '../mocks/productCatalogMockData';

const DealAlert = lazy(() => import('../promotions/components/DealAlert'));

export default function DashboardHomePage({ catalog, modalBlocked, mockContentEnabled = false, catalogUnavailable = false, productSection, rewardAccountId }) {
  const trendingProducts = getProductsByIds(DASHBOARD_SECTION_PRODUCT_IDS.trending, catalog);
  const flashDealProducts = getProductsByIds(DASHBOARD_SECTION_PRODUCT_IDS.flashDeals, catalog);
  const mostSharedProducts = getProductsByIds(DASHBOARD_SECTION_PRODUCT_IDS.mostShared, catalog);
  const topDealProducts = getProductsByIds(DASHBOARD_SECTION_PRODUCT_IDS.topDeals, catalog);
  const bestSellerProducts = getProductsByIds(DASHBOARD_SECTION_PRODUCT_IDS.bestSellers, catalog);
  const pickedProducts = getProductsByIds(DASHBOARD_SECTION_PRODUCT_IDS.pickedForShare, catalog);

  return (
    <>
      {mockContentEnabled && <PromotionCarousel suspended={modalBlocked} />}
      {mockContentEnabled && <TutorialCarousel />}
      {mockContentEnabled && rewardAccountId && <MemberRewardStore key={rewardAccountId} accountId={rewardAccountId} />}
      {!mockContentEnabled && catalogUnavailable && (
        <section className="af-empty" role="status">
          <h1>Your dashboard is ready</h1>
          <p>Product discovery is unavailable because no catalog service is connected yet. Your account and dashboard navigation remain available.</p>
        </section>
      )}
      {productSection('Trending Zaylo products', trendingProducts.length ? trendingProducts : catalog)}
      {mockContentEnabled && (
        <Suspense fallback={<div style={{ minHeight: 160 }} aria-hidden="true" />}>
          <DealAlert />
        </Suspense>
      )}
      {mockContentEnabled && <CampaignCalendar />}
      {productSection('Top-selling flash deals', flashDealProducts, 'flash-deals', 'af-flash')}
      {productSection('Most shared deals', mostSharedProducts, 'most-shared')}
      {productSection('Today’s top deals', topDealProducts, 'top-deals')}
      {[...new Set(catalog.map(product => product.category))].map(category => (
        <div key={category}>
          {productSection(
            `${category} discoveries`,
            catalog.filter(product => product.category === category),
            `store?category=${category}`,
          )}
        </div>
      ))}
      {productSection('Sample best sellers', bestSellerProducts, 'store')}
      {productSection('Picked for your next share', pickedProducts, 'smart-affiliate')}
    </>
  );
}
