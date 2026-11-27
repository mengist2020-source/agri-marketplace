import express from 'express';
const app = express();

app.get('/', (req, res) => res.send('Adama...'));
app.get('/health', (req, res) => res.json(...));

app.get('/api/products', (req, res) => res.json({ message: 'Products endpoint works!' }));

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log('Server...'));
