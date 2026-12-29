/**
 * Public API of the `blog` entity (FSD slice): articles the agent cites, how
 * an answer's citations resolve to them, and how they are shown. Consumers
 * import ONLY from this barrel.
 */
export {
  BlogArticleSchema,
  normalizeCitedArticle,
  normalizeCitedArticles,
  type BlogArticle,
} from "./model/article";
export {
  extractCitationUrls,
  extractInsightsSlug,
  getCitedArticleRefsInOrder,
  getCitedArticlesInOrder,
  isBlogCitation,
  mergeCitedArticlesIntoMap,
  resolveCitedArticle,
  type CitedArticleRef,
} from "./lib/blog-citations";
export { BlogCitation } from "./ui/BlogCitation";
export { BlogCitationsList } from "./ui/BlogCitationsList";
