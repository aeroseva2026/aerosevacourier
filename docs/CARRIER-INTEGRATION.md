# Carrier integration notes

The mapping schema supports `mode`, `tracking_url`, and `api_provider`.
URL mode loads the configured HTTPS URL in an iframe after resolving `{awb}`.
The carrier site must permit framing and support the URL's AWB parameter.
API mode is deliberately not presented as live until a carrier-specific server-side adapter and credentials are configured. Each provider has different authentication, tracking request and event response formats. Keep all credentials in Netlify environment variables and normalize events to `{status, location, message, time}`.
Never scrape a carrier page or attempt to bypass X-Frame-Options / Content-Security-Policy.
