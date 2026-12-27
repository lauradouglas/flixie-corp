/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Shield } from 'lucide-react';

export default function PrivacyView() {
  return (
    <div id="privacy-view" className="relative overflow-hidden pt-24 pb-16">
      {/* Background radial highlight */}
      <div className="absolute top-24 left-1/3 w-[450px] h-[300px] bg-flixie-purple/5 rounded-full blur-[100px] pointer-events-none" />

      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12">
        {/* Header Block */}
        <div className="border-b border-border-custom pb-8 mb-10 space-y-4">
          <div className="flex items-center gap-2.5 text-flixie-purple text-xs font-bold uppercase tracking-wider font-mono">
            <Shield className="h-4 w-4" /> Legal Documents
          </div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-text-primary tracking-tight">
            Privacy Policy
          </h1>
          {/* Release reminder: publish the community policy additions alongside the
              corresponding deployed features and set Last Updated to the publication
              date. Review Apple App Privacy answers separately in App Store Connect. */}
          <p className="text-text-muted text-xs font-mono">
            Last Updated: December 21, 2026
          </p>
        </div>

        {/* Structured Legal Content */}
        <div className="space-y-8 text-text-secondary text-xs sm:text-sm leading-relaxed" id="privacy-policy-document">
          
          <section className="space-y-3">
            <h2 className="font-display font-bold text-base sm:text-lg text-text-primary">1. Information Flixie Collects</h2>
            <p>
              We collect information needed to create your account, provide Flixie’s movie and social features, keep the service safe, and respond to support requests.
            </p>
            
            <p>
              <strong>Website country:</strong> For visitors who are not signed in, Flixie briefly uses the connection’s IP address on its own server to estimate a country for popular films and cinema listings. This lookup does not request GPS access, determine a precise location, send the IP address to a separate lookup service, or store it for this purpose. You can change the country. When signed in, browsing starts with the country saved on your profile.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
              <div className="bg-bg-card border border-border-custom p-4 rounded-xl space-y-2">
                <h3 className="font-bold text-text-primary text-xs uppercase tracking-wider">Account and profile information</h3>
                <ul className="list-disc pl-4 space-y-1 text-xs text-text-secondary">
                  <li><strong>Account details:</strong> Your chosen display name, email address, username, selected country, account identifiers, and authentication status.</li>
                  <li><strong>Profile details:</strong> Your avatar, biography, profile badges, favourite movies, shows, people, genres, and watch providers.</li>
                  <li><strong>Authentication:</strong> Firebase Authentication manages your login credentials. Flixie does not receive or store your password in its application database.</li>
                  <li><strong>Registration platform:</strong> When your account is created, we record whether you registered on the website, iOS or Android to count registrations by platform. This private account record is separate from optional usage analytics and is removed with your account. Older registrations may have an unknown platform.</li>
                </ul>
              </div>

              <div className="bg-bg-card border border-border-custom p-4 rounded-xl space-y-2">
                <h3 className="font-bold text-text-primary text-xs uppercase tracking-wider">Activity and content</h3>
                <ul className="list-disc pl-4 space-y-1 text-xs text-text-secondary">
                  <li><strong>Movie and TV activity:</strong> Watchlists, viewing history and progress, ratings, reviews, recommendations, favourites, custom lists, and list contributions.</li>
                  <li><strong>Social activity:</strong> Friends, groups, collaborative lists, watch requests, responses, group activity, chat messages, and watch-request messages.</li>
                  <li><strong>Flixie Picks polls:</strong> When you vote, we store your choice with your account so you can see and change it. After voting, readers see overall percentages and a vote total. We don’t show them who voted for each answer. Deleting your account removes your vote.</li>
                  <li><strong>Community information:</strong> We store your community memberships, discussions, replies, mentions, reactions, follows, saved posts, and community sharing and notification preferences to provide Flixie’s community features. Saved posts and hidden or muted content preferences are personal controls and are not published as posts.</li>
                  <li><strong>Safety and support:</strong> Reports, blocked-user records, moderation decisions, and information you include in support communications.</li>
                </ul>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-base sm:text-lg text-text-primary">2. Notifications and Technical Information</h2>
            <p>
              If you enable notifications, Flixie stores a Firebase Cloud Messaging push token associated with your account so it can deliver friend, group, list, and watch-request notifications. This token is not used for advertising or cross-app tracking.
            </p>
            <p>
              Community activity, including replies, reactions and mentions, may generate in-app or push notifications according to your preferences. Removing content cannot recall notifications already delivered to another person’s device.
            </p>
            <p>
              Our hosting and authentication providers may process limited technical information, such as request timestamps, IP addresses, and security or error logs, as necessary to operate, secure, and troubleshoot their services. Flixie does not use advertising trackers or sell personal information.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-base sm:text-lg text-text-primary">3. Analytics</h2>
            <p>
              If you choose to allow analytics, Flixie uses Google Analytics for Firebase and PostHog to understand how the app is used and improve its features and reliability. This may collect app interactions, session information, device and operating-system information, an app-instance identifier, and approximate location derived from a masked IP address. Installation identifiers let the analytics providers associate events from this app installation.
            </p>
            <p>
              In app versions that ask about catalogue pages, allowing analytics shares the public ID and, when available, the title or name of the film, show or person you open with PostHog. This includes whether you’re on iOS or Android and, when known, whether you’re signed in. We keep those public IDs, titles and names out of Firebase Analytics. If you previously allowed analytics, we ask again before sharing these details.
            </p>
            <p>
              The mobile apps do not send analytics providers your Flixie account ID, name, email address, username, reviews, messages or watch history. We use controlled campaign labels to understand which Flixie links lead to visits and signups. We do not use advertising pixels, track activity across other apps, or link analytics data to your Flixie account.
            </p>
            <p>
              Analytics is disabled unless you choose to allow it. You can change your choice at any time under Settings → Share usage analytics. Data already processed may remain in aggregated reports in accordance with the providers’ retention and deletion practices.
            </p>
            <p id="website-analytics">
              If you allow website analytics, PostHog records which pages you visit and, where available, whether you’re signed in. For film, TV show and person pages, we send the public catalogue ID and, when available, the title or the name of the cast or crew member you viewed. We do not send your name, Flixie account ID, search text, full URLs, referral codes or form entries.
            </p>
            <p>
              On mobile film pages, we count taps to log or save a film, open viewing options or change the viewing country. We distinguish signups that start with a film log from signups to save a title or browse. We count the first film you log on the website in the signup tab within 24 hours of creating your account. These events exclude the film title and ID, the selected country, streaming services, ratings, reviews and diary notes.
            </p>
            <p>
              We also measure campaign labels, clicks to the App Store or Google Play, use of homepage search and whether account creation, sign-in and saving succeed. We count when film suggestions appear after a save, when you skip them and when you save a suggestion. These events exclude search text and the titles of suggested films. Website campaign labels may be stored locally for up to 30 days after you allow analytics. You can change your choice at any time using Analytics in the signed-in sidebar or Analytics choices at the bottom of the page on other layouts.
            </p>
            <p>
              Your selected film and article choices are kept separately from analytics in this tab and expire after two hours, so they can be saved after signup or sign-in even when analytics is off. Expired article choices aren’t restored when next checked. Article selections include your Watchlist or watched choices and any optional ratings. Account-linked article selections are cleared on sign-out or an account change. In the app, article selections are kept on your device to carry Watchlist and watched choices through signup or sign-in. They expire after two hours, and expired selections are removed when next checked. They are bound to the account that returns; signing out or opening them under another account clears those account-linked choices. If you allow analytics, this tab keeps temporary account markers and the first saved film’s public ID for up to 24 hours after signup. This lets us count the first film logged, the first save and a second distinct film save. These events include neither identifier. Website visits and later app installations are not linked into an identified account journey.
            </p>
            <p>
              PostHog receives limited event types and screen names after consent. Session replay is disabled, and Flixie does not send PostHog your account identifier or create an identified person profile. Internal aggregate reports and event-type notifications are delivered to our private Slack analytics channel. These reports and notifications do not include your account identifiers, movie or programme titles, reviews, messages, or search text.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-base sm:text-lg text-text-primary">4. How Information is Used</h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Create, authenticate, and manage your account and profile.</li>
              <li>Save your movie and television activity, preferences, lists, and viewing progress.</li>
              <li>Provide recommendations and show relevant activity from friends and groups.</li>
              <li>Enable friends, groups, collaborative lists, chat, and watch requests.</li>
              <li>Provide community discussions and public sharing, personalise community discovery, and suggest people with similar interests using information you have chosen to make available through community profile settings.</li>
              <li>Deliver notifications you have allowed.</li>
              <li>Investigate reports, enforce safety rules, prevent abuse, and respond to support requests.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-base sm:text-lg text-text-primary">5. Profile Visibility and Social Sharing</h2>
            <p>
              Flixie is a social service. Your username, avatar, badges, and information you make public may be visible to other Flixie users. Friends may see additional profile and activity information, including your chosen display name, according to the app’s visibility rules.
            </p>
            <p>
              Lists can be private, friends-only, or public. Private lists are visible only to their members, friends-only lists are visible to eligible friends, and public lists may be visible to anyone viewing a profile. Messages and group content are visible to the relevant conversation or group participants. Reviews may be visible to other users, with spoiler content hidden until they choose to reveal it.
            </p>
            <p>
              <strong>Around Flixie sharing:</strong> If you enable “Share on Around Flixie”, your existing and future movie and television reviews, including their ratings, and eligible public personal lists can appear to other Flixie users beyond your friends. Shared reviews may also appear in relevant communities you join. Your watch history, watchlists and watch plans are not included in these public feeds.
            </p>
            <p>
              You can change this setting at any time. Turning it off stops your reviews and eligible lists appearing through Around Flixie. It does not change their visibility elsewhere under existing profile, list or Friends sharing rules.
            </p>
            <p>
              <strong>Discussions and public replies:</strong> Discussions and replies you publish in communities or on public posts can be seen by eligible Flixie users outside your friends. These are separate from the Around Flixie review-sharing setting. Turning that setting off does not delete discussions or public replies; you can delete them individually using their content menu.
            </p>
            <p>
              Leaving a community does not permanently delete your contributions. Content whose visibility depends on your membership may become visible again if you rejoin.
            </p>
            <p>
              <strong>Community identity:</strong> Public contributions display your username, avatar and badges. Separate community profile settings control additional information, such as your biography, favourites and favourite genres. Favourites you make available may be used to suggest people with similar taste.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-base sm:text-lg text-text-primary">6. Third-Party Services</h2>
            <p>
              Flixie uses Firebase Authentication, Firebase Cloud Messaging, Firebase Firestore and Storage, and cloud hosting providers to provide authentication, notifications, chat, image storage, and application services. These providers process only the information needed to perform those functions. Google Analytics for Firebase and PostHog provide optional usage analytics, and Slack receives the internal analytics reports and notifications described above.
            </p>
            <p>
              Movie, television, cast, artwork, and watch-provider information is retrieved from The Movie Database (TMDB). TMDB’s watch-provider data is powered by JustWatch; Flixie does not integrate with JustWatch directly. Flixie may submit ratings to TMDB using anonymous guest sessions. External links open third-party services under their own privacy practices.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-base sm:text-lg text-text-primary">7. Sharing and Sale of Information</h2>
            <p>
              Flixie does not sell your personal information. Information is shared with service providers only where needed to operate Flixie, with other users according to the social and visibility choices described above, or where disclosure is required by law.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-base sm:text-lg text-text-primary">8. Storage and Security</h2>
            <p>
              Information is stored using Flixie’s database and cloud service providers. Flixie uses reasonable technical and organisational safeguards, including encrypted network connections and access controls. No online service can guarantee absolute security.
            </p>
          </section>

          <section id="account-deletion" className="space-y-3 scroll-mt-28">
            <h2 className="font-display font-bold text-base sm:text-lg text-text-primary">9. Data Retention and Account Deletion</h2>
            <p>
              Flixie retains your account and associated information while your account is active or as needed to provide the service. You can permanently delete your account in the app from Profile → Settings → Delete Account.
            </p>
            <p>
              Account deletion removes your profile, login, email address, username, avatars, favourites, ratings, reviews, lists, watch activity, friendships, group memberships, messages, watch requests, notifications, and other associated account data from Flixie’s active systems. Limited redacted safety-report information may be retained where necessary to investigate abuse, prevent repeated misuse, comply with legal obligations, or establish or defend legal claims. Temporary provider backups and operational logs may remain until they expire under the relevant provider’s normal retention cycle.
            </p>
            <p>
              Account deletion also removes community memberships, discussions, replies and other account-linked community records from Flixie’s active systems, subject to the limited safety-related retention described in this policy.
            </p>
            <p>
              Authorised moderators may review reported content and relevant report information, remove content that breaches our rules, and restrict accounts. We retain limited moderation records, including the action taken, its reason and relevant identifiers, where necessary to investigate abuse, prevent repeated misuse and maintain accountability.
            </p>
            <p>
              If you cannot access the app, email <a href="mailto:flixieadmin@gmail.com?subject=Flixie%20account%20deletion%20request" className="text-flixie-purple hover:text-flixie-light underline underline-offset-2">flixieadmin@gmail.com</a> from your registered email address and include your Flixie username. Never send your password. We may ask you to verify account ownership.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-base sm:text-lg text-text-primary">10. Your Rights and Choices</h2>
            <p>
              Depending on where you live, you may have rights to:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Access or obtain a copy of your personal information.</li>
              <li>Correct inaccurate or incomplete information.</li>
              <li>Request deletion of your information.</li>
              <li>Object to or restrict certain processing.</li>
            </ul>
            <p>
              You can edit profile information in the app, control list visibility, manage blocked users, disable notifications in your device settings, or contact us about another privacy request.
            </p>
            <p>
              You can manage Around Flixie sharing, community profile visibility and community notification preferences in the app. You can also delete your discussions and replies, leave communities, and report or block other users. Disabling sharing, leaving a community and deleting content are separate actions with the effects described above.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-base sm:text-lg text-text-primary">11. Children’s Privacy</h2>
            <p>
              Flixie is not intended for children under 13. We do not knowingly collect personal information from children under 13. If you believe a child under 13 has created an account, contact us so that we can investigate and delete the information.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-base sm:text-lg text-text-primary">12. Changes to this Policy</h2>
            <p>
              We may update this Privacy Policy when Flixie’s features or legal obligations change. We will update the date shown above and provide additional notice where required.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-base sm:text-lg text-text-primary">13. Contact Us</h2>
            <p>
              For privacy questions, safety concerns, or data requests, email <a href="mailto:flixieadmin@gmail.com" className="text-flixie-purple hover:text-flixie-light underline underline-offset-2">flixieadmin@gmail.com</a>.
            </p>
          </section>

        </div>
      </section>
    </div>
  );
}
