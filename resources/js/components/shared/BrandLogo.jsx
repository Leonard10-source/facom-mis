const LOGO_SRC = '/brand/logo_facom.jpeg';

export function BrandLogo({
    className = '',
    size = 'md',
    showWordmark = true,
    title = 'FACOM MIS',
    subtitle = 'Systeme d\'information',
    alt = 'Logo FACOM — Fondation Actions Communes',
}) {
    return (
        <div className={`brand-logo brand-logo-${size} ${className}`.trim()}>
            <img className="brand-logo-mark" src={LOGO_SRC} alt={alt} />
            {showWordmark && (
                <div className="brand-logo-wordmark">
                    <strong>{title}</strong>
                    {subtitle ? <small>{subtitle}</small> : null}
                </div>
            )}
        </div>
    );
}

export const brandLogoSrc = LOGO_SRC;
