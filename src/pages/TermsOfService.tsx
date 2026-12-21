import React from 'react';
import { ArrowLeft, Scale, ShieldAlert, CheckCircle2, AlertTriangle, Clock, RefreshCw, FileText, Ban, UserCheck, Mail, MapPin, Phone } from 'lucide-react';

interface TermsOfServiceProps {
  onBack: () => void;
  onNavigatePrivacy?: () => void;
}

export const TermsOfService: React.FC<TermsOfServiceProps> = ({ onBack, onNavigatePrivacy }) => {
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
          {onNavigatePrivacy && (
            <button
              type="button"
              onClick={onNavigatePrivacy}
              className="text-xs sm:text-sm font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
            >
              Privacy Policy &rarr;
            </button>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Document Header Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold mb-4">
            <Scale className="w-4 h-4 text-blue-600" />
            Official Platform Terms &amp; User Agreement
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-3">
            Terms of Service
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-4">
            Please read these Terms of Service carefully before creating an account or using NewGiGs. By accessing or registering on the platform, you agree to be bound by these terms, our identity verification protocols, subscription models, and applicable South African legal standards.
          </p>
          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-500 pt-3 border-t border-slate-100">
            <div><strong>Effective Date:</strong> 1 January 2026</div>
            <div className="w-1.5 h-1.5 rounded-full bg-slate-300 hidden sm:block" />
            <div><strong>Last Updated:</strong> 21 December 2026</div>
            <div className="w-1.5 h-1.5 rounded-full bg-slate-300 hidden sm:block" />
            <div><strong>Governing Law:</strong> Republic of South Africa</div>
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
                Account Registration &amp; Eligibility
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                To register an account or use services on NewGiGs, you must satisfy the following eligibility criteria:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  You must be at least <strong>18 years of age</strong> and possess the legal capacity to enter into a legally binding contract under South African law.
                </li>
                <li>
                  You must provide accurate, complete, and verifiable registration details, including your legal name, surname, active email address, contact telephone number, and residential/business location.
                </li>
                <li>
                  Each individual is permitted to operate only <strong>one primary account</strong>. Creating duplicate accounts, using fake aliases, or sharing login credentials is strictly prohibited.
                </li>
                <li>
                  You are solely responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account.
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
                Seeker &amp; Tenant Responsibilities
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                NewGiGs connects independent service providers (&quot;Seekers&quot;) with clients and gig creators (&quot;Tenants&quot;). Both parties agree to the following standards of conduct:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Seeker Responsibilities:</strong> Seekers warrant that they possess the skills, tools, and lawful capability to perform the trades they advertise. Seekers must deliver services punctually, safely, and in accordance with agreed descriptions and pricing.
                </li>
                <li>
                  <strong>Tenant Responsibilities:</strong> Tenants must provide truthful descriptions of the work requested, ensure safe and lawful working conditions at job locations, and honor agreed payments upon satisfactory completion of services.
                </li>
                <li>
                  <strong>Direct Engagement:</strong> The terms of specific jobs, scheduling, and service remuneration are agreed directly between Seekers and Tenants.
                </li>
                <li>
                  <strong>Honest Ratings &amp; Reviews:</strong> Ratings submitted at the conclusion of a gig must reflect genuine, honest experiences. Manipulation of reviews, reciprocal false praise, or retaliatory ratings is grounds for account penalties.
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
                Identity Verification Requirements
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                To ensure a trustworthy, fraud-free environment for all participants, identity verification is mandatory:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Facial Verification:</strong> Users must submit a clear, live camera selfie verifying their face. This image is displayed as their profile identifier and map marker.
                </li>
                <li>
                  <strong>Official Identification:</strong> Users must upload authentic copies of valid government-issued identification (National ID card, Green ID booklet, passport, or driver&apos;s license).
                </li>
                <li>
                  <strong>Referrer Review:</strong> If you registered through an invite link, your referring member reviews your submitted documents to ensure validity before you can begin earning referral commissions.
                </li>
                <li>
                  <strong>Administrative Audit:</strong> The NewGiGs central administration reserves the right to audit any verification submission and request re-verification if images are blurry, suspect, or mismatched.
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
                Gig Listings &amp; User Conduct
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                All content posted to the interactive map, Seekers directory, or Marketplace must comply with high community standards:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Lawful Content Only:</strong> Gig descriptions, services, and market items must be completely legal under South African statutory and common law.
                </li>
                <li>
                  <strong>Accurate Representation:</strong> Descriptions of goods, prices, locations, and service capabilities must be accurate and up to date.
                </li>
                <li>
                  <strong>Prohibited Conduct:</strong> Users must not harass, threaten, discriminate against, or defraud other members. Discrimination based on race, gender, nationality, religion, disability, or sexual orientation will result in an immediate, permanent ban.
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
                Subscription Fees, Renewals &amp; Cancellations
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                NewGiGs utilizes a community-based peer subscription model:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Trial Countdown:</strong> New accounts receive an initial trial window (default 30 days or configured period). During the trial, you can explore the platform and post listings.
                </li>
                <li>
                  <strong>Monthly Subscription:</strong> Upon trial completion, continued active access requires payment of a monthly subscription fee directly to your designated referrer (or platform administration).
                </li>
                <li>
                  <strong>Payment Execution:</strong> Subscriptions are paid via direct Electronic Funds Transfer (EFT) to the banking details provided on your referrer&apos;s verified profile.
                </li>
                <li>
                  <strong>Proof of Payment Upload:</strong> Users must upload legible digital proof-of-payment receipts through the in-app subscription interface for referrer verification and approval.
                </li>
                <li>
                  <strong>Voluntary Cancellation:</strong> You may cancel your subscription or disable your account at any time via Settings without penalty.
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
                Failed Payments, Grace Periods &amp; Account Suspension
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                To maintain active listings and community trust, the following rules govern payment lapses and referral processing:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>30-Day Payment Grace Period:</strong> If a monthly subscription is not renewed by its due date, the account enters a 30-day grace period. Access to publish new services or marketplace listings is restricted until renewed.
                </li>
                <li>
                  <strong>Referral Review SLA (24-Hour Rule):</strong> Referring members must review and respond to new referral verification submissions within <strong>24 hours</strong>.
                </li>
                <li>
                  <strong>5-Hour Final Grace Window:</strong> If a referrer fails to respond within 24 hours, the system issues an urgent warning and provides a final 5-hour grace window.
                </li>
                <li>
                  <strong>3-Warning Freeze Policy:</strong> If a referrer fails to respond within the grace window, the pending referral is reassigned to the central administration (<code>Lucihanomatthews@gmail.com</code>) to protect the applicant, and the referrer receives an official warning. Accumulating <strong>3 warnings</strong> results in an automatic account freeze.
                </li>
              </ul>
            </div>
          </section>

          {/* Section 7 */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                7
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Fraud, Scams &amp; Prohibited Activities
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                NewGiGs enforces strict zero tolerance for fraudulent, abusive, or harmful conduct, including:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  Submitting forged, altered, or stolen identity documents.
                </li>
                <li>
                  Uploading fake, edited, or counterfeit bank deposit receipts or proof-of-payment documents.
                </li>
                <li>
                  Identity theft, impersonating another person, or operating accounts on behalf of unauthorized parties.
                </li>
                <li>
                  Soliciting payments for fictitious gigs or goods without the intent to perform or deliver.
                </li>
                <li>
                  Attempting to reverse-engineer, exploit, or disrupt the platform&apos;s map, server, or database infrastructure.
                </li>
              </ul>
              <p className="text-xs text-rose-600 font-semibold mt-2">
                Violations will result in immediate permanent account termination, forfeiture of accrued earnings, and reporting to law enforcement authorities.
              </p>
            </div>
          </section>

          {/* Section 8 */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                8
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Disputes &amp; Limitation of Liability
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                Please read this section carefully, as it outlines the limits of our legal liability:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Platform as Technology Intermediary:</strong> NewGiGs provides an open-market communications platform, mapping locator, and directory technology. We are not an employer, labor broker, general contractor, or insurer of any Seeker or Tenant.
                </li>
                <li>
                  <strong>No Quality or Performance Guarantee:</strong> While NewGiGs verifies identity credentials, we do not inspect physical worksites or guarantee the quality, safety, or legality of gigs performed.
                </li>
                <li>
                  <strong>Limitation of Liability:</strong> To the maximum extent permitted under applicable South African legislation (including the Consumer Protection Act 68 of 2008), NewGiGs and its operators shall not be liable for any direct, indirect, incidental, special, punitive, or consequential damages resulting from user interactions, performance or non-performance of gigs, peer-to-peer payments, or system interruptions.
                </li>
                <li>
                  <strong>Dispute Resolution:</strong> Seekers and Tenants agree to attempt resolution of job disputes amicably and in good faith. Platform administrators may facilitate communication but do not act as formal arbiters of civil contracts.
                </li>
              </ul>
            </div>
          </section>

          {/* Section 9 */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                9
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Account Termination
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                Accounts may be terminated under the following conditions:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>By the User:</strong> You may close or disable your account at any time via Settings or by submitting a written request to <a href="mailto:Lucihanomatthews@gmail.com" className="text-blue-600 underline">Lucihanomatthews@gmail.com</a>.
                </li>
                <li>
                  <strong>By the Platform:</strong> We reserve the right to immediately suspend or permanently delete any account that breaches these Terms, commits fraud, harasses other members, or repeatedly violates the referral response SLA.
                </li>
                <li>
                  <strong>Survival:</strong> Clauses relating to user conduct, intellectual property, limitation of liability, and governing law shall survive any account termination.
                </li>
              </ul>
            </div>
          </section>

          {/* Section 10 */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                10
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Applicable South African Law &amp; Jurisdiction
              </h2>
            </div>
            <div className="text-sm sm:text-base text-slate-600 space-y-3 leading-relaxed">
              <p>
                These Terms of Service are governed by, interpreted, and enforced in accordance with the substantive laws of the <strong>Republic of South Africa</strong>.
              </p>
              <p>
                Any legal proceeding, controversy, or dispute arising out of or related to these Terms or the use of NewGiGs shall be submitted to the exclusive jurisdiction of the Magistrates&apos; Court or the High Court of South Africa having competent jurisdiction.
              </p>
            </div>
          </section>

          {/* Business Contact Details Card */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-3">
              Platform Administration &amp; Legal Enquiries
            </h3>
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-2 text-sm text-slate-700">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-blue-600 flex-shrink-0" />
                <span><strong>Administrator &amp; Founder:</strong> Luci Hano Matthews</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-600 flex-shrink-0" />
                <span><strong>Legal &amp; Support Email:</strong> <a href="mailto:Lucihanomatthews@gmail.com" className="text-blue-600 underline">Lucihanomatthews@gmail.com</a></span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-blue-600 flex-shrink-0" />
                <span><strong>Registered Office Placeholder:</strong> [Insert Registered Business Address, South Africa]</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-blue-600 flex-shrink-0" />
                <span><strong>Telephone Placeholder:</strong> [Insert Official Contact Telephone Number]</span>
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
          {onNavigatePrivacy && (
            <button
              type="button"
              onClick={onNavigatePrivacy}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm transition-colors cursor-pointer text-center"
            >
              Read Privacy Policy &rarr;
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
