const express = require('express');
const { preAuthorize, permitAll, hasRole, isStoreOwner } = require('../middlewares/preAuthorize');
const c = require('../controllers/storeController');

const router = express.Router();
// Raw file body (no multipart); runs after preAuthorize so unauthorized uploads are never buffered.
const image = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '2mb' });

const anyone = preAuthorize(permitAll);
const admin = preAuthorize(hasRole('admin'));
const adminOwner = preAuthorize(hasRole('admin'), isStoreOwner);

router.get('/store-types', anyone, c.types);
router.get('/provinces', anyone, c.provinces);
router.get('/provinces/:id/districts', anyone, c.districts);
router.get('/districts/:id/subdistricts', anyone, c.subdistricts);
router.get('/stores', anyone, c.list);
router.get('/stores/mine', admin, c.mine); // must stay before /stores/:id
router.get('/stores/:id', anyone, c.get);
router.post('/stores', admin, c.create);
router.patch('/stores/:id', adminOwner, c.update);
router.put('/stores/:id/profile-image', adminOwner, image, c.uploadImage);
router.delete('/stores/:id', adminOwner, c.remove);
module.exports = router;
