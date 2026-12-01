// Tappable Privacy Policy / Terms links, shown in Profile (customers) and
// Settings (garages) so the policies are reachable after login too — not only
// on the sign-in screen. target="_blank" makes Capacitor open them in the
// device browser. Hosted as static pages on the marketing site.
export default function LegalLinks() {
    return (
        <div className="flex items-center justify-center gap-4 text-xs text-slate-400 dark:text-[var(--app-muted)] pt-1">
            <a
                href="https://knowyourmechanic.com/privacy.html"
                target="_blank"
                rel="noreferrer"
                className="underline"
            >
                Privacy Policy
            </a>
            <span aria-hidden>·</span>
            <a
                href="https://knowyourmechanic.com/terms.html"
                target="_blank"
                rel="noreferrer"
                className="underline"
            >
                Terms of Service
            </a>
        </div>
    );
}
