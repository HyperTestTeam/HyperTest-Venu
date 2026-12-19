import { Link } from 'react-router-dom';
import { affiliatePath } from '../DashboardCompat';

export default function ContestPreviewPage() {
  return (
    <>
      <div className="af-page-heading">
        <h1>Make space for a new challenge.</h1>
        <p>Contest preview. No live contest or reward has been announced.</p>
      </div>
      <section className="af-panel">
        <div className="af-guide-icon" aria-hidden="true">☆</div>
        <h2>Build your sharing confidence</h2>
        <p>Sample challenge: learn about products, try a demo link, and read commission guidance.</p>
        <progress max="3" value="0" />
        <p>Sample progress: 0 of 3. This is not eligibility for a prize.</p>
        <Link className="af-primary" to={affiliatePath('learning')}>Start with a guide →</Link>
        <details>
          <summary>Eligibility & reward information</summary>
          <p>Future contests need approved rules, eligibility, dates and rewards. There is currently no enrollment or prize.</p>
        </details>
      </section>
    </>
  );
}
