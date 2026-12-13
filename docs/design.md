# Design notes

The home dashboard uses the [IBM data visualization guidance](https://www.ibm.com/design/language/data-visualization/design/basics/) and [Michelin dashboard principles](https://designsystem-indus.michelin.com/data-visualization/design-guidelines/principles-of-a-dashboard). The ring divides the 388 titles into three groups with counts in plain text. Direct labels over the green bars compare games without any reported work by year. On phones, the charts and suggestion share one space so the new listings and search stay within reach.

The [regional chart](../site/app.js) uses [100% stacked bars](https://www.datawrapper.de/docs/how-to-create-a-stacked-bar-chart) with the total size of each release group and a breakdown in games and percentages. Green consistently identifies games without reported work. The finder keeps these totals visible while filtering its list of open games. The displayed region groups are mutually exclusive.

The primary view is a cover index. A single photographic illustration, the four-color mark and the typography give the collection its Nintendo 64 identity. Similar visual elements stay out of the results area so the cover art is easy to compare. This follows the emphasis on recognizable, site-specific visuals in [Webflow’s 2026 survey](https://webflow.com/blog/web-design-trends-2026).

The alternative list is designed for comparing owners, project types and activity. The search and filter controls sit directly above the results. [Carbon’s table guidance](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) informed the toolbar and row feedback. Project types include text labels so color is supplementary.

The game detail opens in a native dialog with a heading, close button, Escape support and a URL fragment for each title. The interaction follows the [W3C dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). The view is designed for use at a project subpath on GitHub Pages and from a local file.
