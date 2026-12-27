module.exports = (err, req, res, next) => {
  // Strip sensitive request config/objects from Axios or HTTP errors to prevent leaking keys/headers
  if (err && typeof err === 'object') {
    if (err.config) delete err.config;
    if (err.request) delete err.request;
    if (err.response && typeof err.response === 'object') {
      if (err.response.config) delete err.response.config;
      if (err.response.request) delete err.response.request;
    }
  }

  const status = err?.status || 500;
  const isDev = process.env.NODE_ENV === 'development';
  console.error('❌ Error:', isDev ? err?.stack || err?.message : err?.message || 'Unknown error');

  const message =
    (status >= 400 && status < 500) || err?.expose === true || isDev
      ? err?.message || 'Internal server error'
      : 'Internal server error';

  res.status(status).json({
    error: message,
    ...(isDev && { stack: err?.stack }),
  });
};
