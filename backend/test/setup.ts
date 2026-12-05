// Imported first by the test helpers, before the app reads its settings:
// the tests always use a throwaway database, never the one in backend/.env.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/wash-me-ney-ney-test';
