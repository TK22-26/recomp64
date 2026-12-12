# Design notes

The primary view is a cover index. A single photographic illustration, the four-color mark and the typography give the collection its Nintendo 64 identity. Similar visual elements stay out of the results area so the cover art is easy to compare. This follows the emphasis on recognizable, site-specific visuals in [Webflow’s 2026 survey](https://webflow.com/blog/web-design-trends-2026).

The alternative list is designed for comparing owners, project types and activity. The search and filter controls sit directly above the results. [Carbon’s table guidance](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) informed the toolbar and row feedback. Project types include text labels so color is supplementary.

The game detail opens in a native dialog with a heading, close button, Escape support and a URL fragment for each title. The interaction follows the [W3C dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). The view is designed for use at a project subpath on GitHub Pages and from a local file.
