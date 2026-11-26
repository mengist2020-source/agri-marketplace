import express from 'express';
const app = express();

app.get('/', (req, res) => res.send('Adama AgriBridge is running!'));
app.get('/health', (req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log('Server running on ' + PORT));
