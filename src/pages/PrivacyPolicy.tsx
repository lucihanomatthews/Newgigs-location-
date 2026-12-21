import React from 'react';
import { ShieldCheck, ArrowLeft, Lock, FileText, UserCheck, Eye, Database, CreditCard, Scale, AlertCircle, Mail, Phone, MapPin, CheckCircle2 } from 'lucide-react';

interface PrivacyPolicyProps {
  onBack: () => void;
  onNavigateTerms?: () => void;
}

export const PrivacyPolicy: React.FC<PrivacyPolicyProps> = ({ onBack, onNavigateTerms }) => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans flex flex-col">
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            aria-label="Back to NewGiGs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to App</span>
          </button>
          <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
            <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white font-black text-sm">
              N
            </div>
            <span className="font-extrabold text-slate-900 tracking-tight text-base sm:text-lg">
              New<span className="text-blue-600">GiGs</span>
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {onNavigateTerms && (
            <button
              type="button"
              onClick={onNavigateTerms}
              className="text-xs sm:text-sm font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
            >
              Terms of Service &rarr;
            </button>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Document Header Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold mb-4">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            Official Platform Legal Document
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-3">
            Privacy Policy
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-4">
            This Privacy Policy explains how NewGiGs collects, uses, processes, discloses, and protects your personal information when you use our community services platform, interactive map, identity verification features, gig listings, and referral subscription features.
          </p>
          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-500 pt-3 border-t border-slate-100">
            <div><strong>Effective Date:</strong> 1 January 2026</div>
            <div className="w-1.5 h-1.5 rounded-full bg-slate-300 hidden sm:block" />
            <div><strong>Last Updated:</strong> 21 December 2026</div>
            <div className="w-1.5 h-1.5 rounded-full bg-slate-300 hidden sm:block" />
            <div><strong>Jurisdiction:</strong> Republic of South Africa</div>
          </div>
        </div>

        {/* Content Sections */}
        <div className="space-y-6">
          {/* Section 1 */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                1
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Personal Information We Collect
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                To provide a secure, peer-verified platform connecting local service providers, gig workers, and clients, NewGiGs collects the following categories of personal information:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Account Identification:</strong> Full first name, surname, email address, contact telephone number, and physical or service locality (city, suburb, province/state, and country).
                </li>
                <li>
                  <strong>Verification &amp; Biometric Photo Data:</strong> Live device camera selfies and photographs uploaded to confirm identity and display profile trust markers on the map.
                </li>
                <li>
                  <strong>Identity Documentation:</strong> Government-issued identity credentials (such as South African Smart ID cards, Green ID books, valid passports, or driver&apos;s licenses) submitted for account verification.
                </li>
                <li>
                  <strong>Gig &amp; Listing Information:</strong> Service trades, descriptions, rates, budgets, job locations, marketplace item photos, specifications, and client hire requests.
                </li>
                <li>
                  <strong>Subscription &amp; Bank Transfer Records:</strong> User banking details (bank name, account holder, account number/IBAN, branch/routing code) provided for direct peer-to-peer referral subscriptions, along with uploaded digital proof-of-payment receipts.
                </li>
                <li>
                  <strong>Geolocation &amp; Map Coordinates:</strong> Approximate or GPS location data used to display nearby services, plan travel navigation to gig or item destinations, and calculate proximity radii.
                </li>
                <li>
                  <strong>Platform Communications &amp; Ratings:</strong> In-app hire requests, responses, ratings, reviews, and referral review notes.
                </li>
              </ul>
            </div>
          </section>

          {/* Section 2 */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                2
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Google Account Authentication
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                NewGiGs allows users to authenticate using Google OAuth through our authentication provider. When you sign in with Google:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  We receive basic authentication metadata including your verified Google email address, display name, and avatar image URL.
                </li>
                <li>
                  We <strong>never</strong> access, collect, or store your Google account password.
                </li>
                <li>
                  We do not request permissions to access your private Google Drive, Gmail, Calendar, Contacts, or other Google Workspace resources.
                </li>
                <li>
                  You can revoke NewGiGs&apos; access to your Google account at any time via your Google Account Security Settings.
                </li>
              </ul>
            </div>
          </section>

          {/* Section 3 */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                3
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Selfies, Profile Pictures &amp; ID Document Verification
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                Community safety and fraud prevention are foundational to NewGiGs. For this reason, the platform implements identity verification:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Face Selfies:</strong> A live selfie taken with your device camera is attached to your profile. This picture appears on your user pin and service listings on the map so community members can visually confirm who is arriving for a job.
                </li>
                <li>
                  <strong>Protected ID Documents:</strong> Government identity documents submitted during verification are stored in restricted cloud storage buckets.
                </li>
                <li>
                  <strong>Access Limitation:</strong> Uploaded identity documents are accessible only to you, your direct verified referrer who reviews your application, and the primary platform administrative reviewer (<code>Lucihanomatthews@gmail.com</code>). They are never publicly exposed or shared with third-party advertisers.
                </li>
                <li>
                  <strong>Protection Against Tampering:</strong> Verified identity documents are marked with administrative protection flags to prevent arbitrary alteration or unauthorized deletion.
                </li>
              </ul>
            </div>
          </section>

          {/* Section 4 */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                4
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Data Storage, Security &amp; Retention
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                We employ reasonable technical and organizational measures to safeguard your personal data:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Database &amp; Cloud Storage:</strong> Structured account details, listings, and referrals are maintained in cloud PostgreSQL database infrastructure with encrypted connections (TLS/HTTPS) and database Row-Level Security (RLS) rules.
                </li>
                <li>
                  <strong>Local Client Storage:</strong> Application preferences (such as audio volume, sound toggles, and notification markers) and temporary session caches are stored locally on your device via browser local storage.
                </li>
                <li>
                  <strong>Retention Period:</strong> Active account data is retained for as long as your account remains open and active. When you cancel or disable your account, service listings are taken offline immediately.
                </li>
                <li>
                  <strong>Audit Records:</strong> For security and dispute resolution, basic audit logs (such as administrative approvals or suspensions) are maintained in secure logs.
                </li>
              </ul>
            </div>
          </section>

          {/* Section 5 */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                5
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Subscription &amp; Payment Information
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                NewGiGs operates a community referral network where subscription fees are paid directly between members and their designated referrers:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Bank Details:</strong> Bank transfer details you enter in your profile are displayed to members who registered through your direct referral link so they can fulfill their monthly subscription fee to you.
                </li>
                <li>
                  <strong>Proof of Payment:</strong> Digital receipts or bank deposit documents uploaded to confirm payment are stored in secured storage and made visible to the recipient referrer for verification and approval.
                </li>
                <li>
                  <strong>No Credit Card Storage:</strong> NewGiGs does not process or store credit card numbers or banking PINs. All payments are executed off-platform through your standard banking application (EFT).
                </li>
              </ul>
            </div>
          </section>

          {/* Section 6 */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                6
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                POPIA Privacy Rights (South Africa)
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                Under the Protection of Personal Information Act No. 4 of 2013 (POPIA), data subjects in the Republic of South Africa are entitled to specific rights concerning their personal information:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Right to Access:</strong> You may request confirmation of whether NewGiGs holds personal information about you, and request a copy of that information.
                </li>
                <li>
                  <strong>Right to Rectification:</strong> You have the right to request the correction or updating of any inaccurate, outdated, or incomplete personal information.
                </li>
                <li>
                  <strong>Right to Object:</strong> You have the right to object, on reasonable grounds, to the processing of your personal information.
                </li>
                <li>
                  <strong>Right to Erasure:</strong> You may request the deletion or destruction of your personal information where NewGiGs is no longer authorized to retain it.
                </li>
                <li>
                  <strong>Right to Lodge a Complaint:</strong> If you believe your personal information has been handled unlawfully, you have the right to lodge a complaint with the South African Information Regulator:
                  <div className="mt-2 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600">
                    <div><strong>The Information Regulator (South Africa)</strong></div>
                    <div>Address: JD House, 27 Stiemens Street, Braamfontein, Johannesburg, 2001</div>
                    <div>Email: <a href="mailto:complaints.IR@justice.gov.za" className="text-blue-600 underline">complaints.IR@justice.gov.za</a> / <a href="mailto:inforeg@justice.gov.za" className="text-blue-600 underline">inforeg@justice.gov.za</a></div>
                    <div>Website: <a href="https://inforegulator.org.za" target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">inforegulator.org.za</a></div>
                  </div>
                </li>
              </ul>
              <p className="text-xs text-slate-500 italic mt-2">
                * Note: NewGiGs implements safeguards to respect these rights while balancing fraud prevention, user safety, and legal record-keeping obligations.
              </p>
            </div>
          </section>

          {/* Section 7 */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                7
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Account Deletion &amp; Data Removal Requests
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                You may request account closure and removal of your personal information at any time:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>In-App Disabling:</strong> You can temporarily disable your account at any time in the Profile Settings view, which immediately takes all your gig listings and service pins offline from the public map.
                </li>
                <li>
                  <strong>Permanent Deletion:</strong> To request permanent deletion of your profile, email <a href="mailto:Lucihanomatthews@gmail.com" className="text-blue-600 underline font-medium">Lucihanomatthews@gmail.com</a> with the subject line <em>&quot;Account Deletion Request&quot;</em> from your registered email address.
                </li>
                <li>
                  <strong>Processing Timeline:</strong> We verify deletion requests and remove public profile data, photos, and active listings within 30 days of receipt, subject to legitimate fraud prevention or dispute records.
                </li>
              </ul>
            </div>
          </section>

          {/* Section 8 */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                8
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Contact Details for Privacy Enquiries
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                If you have questions, comments, or requests regarding this Privacy Policy or our data processing practices, please contact our administrative office:
              </p>
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-2 text-sm text-slate-700">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <span><strong>Designated Administrator:</strong> Luci Hano Matthews</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <span><strong>Email:</strong> <a href="mailto:Lucihanomatthews@gmail.com" className="text-blue-600 underline">Lucihanomatthews@gmail.com</a></span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <span><strong>Information Officer Placeholder:</strong> [Insert Appointed Information Officer Name]</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <span><strong>Registered Office Placeholder:</strong> [Insert Registered Business Address, South Africa]</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <span><strong>Telephone Placeholder:</strong> [Insert Business Contact Number]</span>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-slate-200">
          <button
            type="button"
            onClick={onBack}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition-colors cursor-pointer text-center"
          >
            &larr; Return to NewGiGs App
          </button>
          {onNavigateTerms && (
            <button
              type="button"
              onClick={onNavigateTerms}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm transition-colors cursor-pointer text-center"
            >
              Read Terms of Service &rarr;
            </button>
          )}
        </div>
      </main>

      {/* Page Footer */}
      <footer className="mt-12 bg-white border-t border-slate-200 py-6 px-4 text-center text-xs text-slate-500">
        <p>&copy; {new Date().getFullYear()} NewGiGs. All rights reserved. Operating in the Republic of South Africa.</p>
      </footer>
    </div>
  );
};
