const db = require('../db');

module.exports = function (request, response, next) {
  request.db = db;
  
  next();
};