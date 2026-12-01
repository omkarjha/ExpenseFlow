import ApiError from '../utils/ApiError.js'

export default function notFoundHandler(_request, _response, next) {
  next(new ApiError(404, 'NOT_FOUND', 'Route not found.'))
}
