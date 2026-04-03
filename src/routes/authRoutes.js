const express = require('express');
const router = express.Router();
const { register, login } = require('../controllers/authController');
const validate = require('../middleware/validate');
const { registerUserSchema, loginSchema } = require('../utils/validators');

router.post('/register', validate(registerUserSchema),register);
router.post('/login',validate(loginSchema),login);

module.exports = router;
