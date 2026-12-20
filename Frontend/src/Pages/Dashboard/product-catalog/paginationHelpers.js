export const PRODUCTS_PER_PAGE = 9;

export function parsePageNumber(rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === '') return 1;
  if (typeof rawValue === 'number') {
    return Number.isInteger(rawValue) && rawValue >= 1 ? rawValue : 1;
  }
  const normalized = String(rawValue).trim();
  if (!/^\d+$/.test(normalized)) return 1;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
}

export function paginateItems(items = [], requestedPage = 1, pageSize = PRODUCTS_PER_PAGE) {
  const list = Array.isArray(items) ? items : [];
  const safeSize = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : PRODUCTS_PER_PAGE;
  const totalItems = list.length;
  const totalPages = totalItems > 0 ? Math.ceil(totalItems / safeSize) : 0;
  const parsedPage = parsePageNumber(requestedPage);
  const currentPage = totalPages > 0 ? Math.min(parsedPage, totalPages) : 1;
  const startIndex = totalItems > 0 ? (currentPage - 1) * safeSize : 0;
  const endIndex = totalItems > 0 ? Math.min(startIndex + safeSize, totalItems) : 0;
  const startItem = totalItems > 0 ? startIndex + 1 : 0;
  const endItem = endIndex;
  const showPagination = totalItems > safeSize;

  return {
    items: list.slice(startIndex, endIndex),
    currentPage,
    totalPages,
    totalItems,
    pageSize: safeSize,
    startItem,
    endItem,
    showPagination,
    rangeText: totalItems > 0
      ? `Showing ${startItem}–${endItem} of ${totalItems} ${totalItems === 1 ? 'product' : 'products'}`
      : '',
  };
}

export function getPaginationItems(currentPage, totalPages) {
  if (!Number.isInteger(totalPages) || totalPages <= 1) return [];
  const safeCurrent = Math.min(Math.max(parsePageNumber(currentPage), 1), totalPages);

  if (totalPages <= 6) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const items = [1];
  let windowStart = Math.max(2, safeCurrent - 1);
  let windowEnd = Math.min(totalPages - 1, safeCurrent + 1);

  if (safeCurrent <= 3) {
    windowStart = 2;
    windowEnd = 3;
  } else if (safeCurrent >= totalPages - 2) {
    windowStart = totalPages - 2;
    windowEnd = totalPages - 1;
  }

  // Never show an ellipsis that hides only a single page number.
  if (windowStart === 3) {
    items.push(2);
  } else if (windowStart > 3) {
    items.push('ellipsis-left');
  }

  for (let page = windowStart; page <= windowEnd; page += 1) {
    items.push(page);
  }

  if (windowEnd === totalPages - 2) {
    items.push(totalPages - 1);
  } else if (windowEnd < totalPages - 2) {
    items.push('ellipsis-right');
  }

  items.push(totalPages);
  return items;
}

export function buildPageParams(params, targetPage) {
  const next = new URLSearchParams(params);
  const safePage = parsePageNumber(targetPage);
  if (safePage > 1) {
    next.set('page', String(safePage));
  } else {
    next.delete('page');
  }
  return next;
}
