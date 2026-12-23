// 统一错误体：{code, message, field} 三键，HTTP 状态码与 code 一一对应。
export function fail(res, status, code, message, field = null) {
  return res.status(status).json({ code, message, field })
}

export function parsePaging(query) {
  const page = query.page === undefined ? 1 : Number(query.page)
  const pageSize = query.page_size === undefined ? 10 : Number(query.page_size)
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    return null
  }
  return { page, pageSize, offset: (page - 1) * pageSize }
}
