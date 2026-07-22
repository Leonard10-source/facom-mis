export function Button({
    children,
    loading = false,
    variant = 'primary',
    size = 'md',
    className = '',
    type = 'submit',
    disabled = false,
    ...props
}) {
    const variantClass = {
        primary: 'primary-button',
        ghost: 'ghost-button',
        danger: 'danger-button',
        soft: 'soft-button',
    }[variant] || 'primary-button';

    const sizeClass = size === 'sm' ? 'button-sm' : size === 'lg' ? 'button-lg' : '';

    return (
        <button
            {...props}
            type={type}
            className={[variantClass, sizeClass, className].filter(Boolean).join(' ')}
            disabled={Boolean(loading || disabled)}
        >
            {loading ? 'Traitement...' : children}
        </button>
    );
}
