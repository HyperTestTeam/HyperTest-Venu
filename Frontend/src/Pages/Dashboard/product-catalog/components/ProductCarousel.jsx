import AffiliateCarousel from '../../components/AffiliateCarousel';
export default function ProductCarousel({ title, products, renderCard }) {
  return <AffiliateCarousel label={title}>{products.map(renderCard)}</AffiliateCarousel>;
}
