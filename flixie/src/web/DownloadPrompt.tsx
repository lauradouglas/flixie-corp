import { site } from "../site";
export default function DownloadPrompt() {
  return (
    <section className="fx-download-prompt" aria-label="Download Flixie">
      <img src="/web/flixie-f.png" alt="" width="48" height="48" />
      <div className="fx-download-content">
        <div className="fx-download-copy">
          <h2>Download Flixie on your phone</h2>
          <p>Your watchlist, film diary and friends, on your phone.</p>
        </div>
        <div className="fx-store-badges">
          <a className="fx-store-badge fx-store-apple" href={site.iosUrl}>
            <img src="/web/stores/app-store.svg" alt="Download on the App Store" width="144" height="48" />
          </a>
          <a className="fx-store-badge fx-store-google" href={site.androidUrl}>
            <img src="/web/stores/google-play.png" alt="Get it on Google Play" width="176" height="68" />
          </a>
        </div>
      </div>
    </section>
  );
}
