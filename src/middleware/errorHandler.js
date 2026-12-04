const MESSAGES = {
  400: ['Invalid request', 'We could not understand that request. Please check it and try again.'],
  403: ['Request not accepted', 'Your session may have expired. Return to the portal and try again.'],
  404: ['Page not found', 'The page does not exist or is no longer available.'],
  413: ['Request too large', 'You sent more information than we can accept.'],
  500: ['Something went wrong', 'The problem is on our side. Please try again shortly.'],
  503: ['Ticketing system unavailable', 'We could not reach the ticketing system. Please try again in a few minutes.'],
};

function renderError(req, res, status) {
  const [title, message] = MESSAGES[status] ?? MESSAGES[status < 500 ? 400 : 500];
  res.status(status).render('error', { title, message, requestId: req.id });
}

/** Runs when no route matched. */
export function notFound(req, res) {
  renderError(req, res, 404);
}

/** Logs the real error but shows the user only a generic message. */
export function errorHandler(logger) {
  // Express recognises error handlers by their four parameters.
  return (err, req, res, next) => {
    const status = err.status >= 400 && err.status < 600 ? err.status : 500;
    logger[status >= 500 ? 'error' : 'warn']({ err, requestId: req.id }, 'Request failed');

    if (res.headersSent) return next(err);
    renderError(req, res, status);
  };
}
