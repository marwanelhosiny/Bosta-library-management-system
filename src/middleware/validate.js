const { error } = require('../utils/response');


const validate = (schema, target = 'body') => {
  return (req, res, next) => {
    const { error: validationError, value } = schema.validate(req[target], {
      abortEarly: false,    
      stripUnknown: true,   // remove unknown fields (protection against injection)
      convert: true,        
    });

    if (validationError) {
      const details = validationError.details.map((d) => d.message);
      return error(res, 'Validation failed', 422, details);
    }

    req[target] = value; // replace with sanitized value
    next();
  };
};

module.exports = validate;
