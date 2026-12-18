const app = require('./app');
const { port } = require('./config');

app.listen(port, () => console.log(`BarangayConnect running at http://localhost:${port}`));
