import { Send } from 'lucide-react';

export default function SocialDraftPage({ page, message, setMessage, copyText }) {
  const isTelegram = page === 'telegram';

  return (
    <>
      <div className="af-page-heading">
        <h1>{isTelegram ? 'Take your finds to Telegram.' : 'More thoughtful conversations.'}</h1>
        <p>Feature preview · External accounts and automation are not connected.</p>
      </div>
      <section className="af-panel">
        <h2>{isTelegram ? 'Prepare a channel caption' : 'Preview an Instagram reply'}</h2>
        <label htmlFor="af-caption">Your draft message</label>
        <textarea
          id="af-caption"
          value={message}
          onChange={event => setMessage(event.target.value)}
          placeholder="Thanks for your interest! Here is a sample Zaylo product…"
          rows="5"
          maxLength="1500"
        />
        <button className="af-primary" disabled={!message.trim()} onClick={() => copyText(message)}>
          Copy draft
        </button>
        <p>
          Draft only, kept in this page’s memory.{' '}
          {isTelegram
            ? 'For manual product sharing, use Share on → Telegram from a product card.'
            : 'Account linking, consent, triggers and automatic messages require the official integration.'}
        </p>
        <div className="af-integration-note">
          <Send size={22} />
          <div>
            <strong>Integration required</strong>
            <p>No messages will be sent automatically. No account connection has been created.</p>
          </div>
        </div>
      </section>
    </>
  );
}
