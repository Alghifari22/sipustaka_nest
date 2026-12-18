import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { Book } from './books/book.entity';
import { BooksController } from './books/books.controller';
import { BooksService } from './books/books.service';
import { Loan } from './loans/loan.entity';
import { LoansController } from './loans/loans.controller';
import { LoansService } from './loans/loans.service';
import { User } from './users/users.entity';
import { UsersService } from './users/users.service';

function createMemoryRepo(initial = []) {
  let seq = 1;
  const rows = [...initial];
  return {
    _rows: rows,
    create(data) {
      return { ...data };
    },
    async save(entity) {
      if (entity.id) {
        const idx = rows.findIndex((r) => r.id === entity.id);
        if (idx >= 0) {
          rows[idx] = { ...rows[idx], ...entity, updated_at: new Date() };
          return rows[idx];
        }
      }
      const saved = {
        ...entity,
        id: seq++,
        created_at: new Date(),
        updated_at: new Date(),
      };
      rows.push(saved);
      return saved;
    },
    async findOne({ where }) {
      return (
        rows.find((r) =>
          Object.entries(where).every(([k, v]) => r[k] === v),
        ) || null
      );
    },
    async find({ where } = {}) {
      if (!where) return [...rows];
      return rows.filter((r) =>
        Object.entries(where).every(([k, v]) => r[k] === v),
      );
    },
    async remove(entity) {
      const idx = rows.findIndex((r) => r.id === entity.id);
      if (idx >= 0) rows.splice(idx, 1);
      return entity;
    },
  };
}

describe('SiPustaka REST API', () => {
  let app;
  let usersRepo;
  let booksRepo;
  let loansRepo;
  let tokenUser1;
  let tokenUser2;
  let bookId;
  let loanId;

  beforeAll(async () => {
    usersRepo = createMemoryRepo();
    booksRepo = createMemoryRepo();
    loansRepo = createMemoryRepo();

    // Attach relational hydration on findOne/find for books and loans
    const origBookFindOne = booksRepo.findOne.bind(booksRepo);
    booksRepo.findOne = async (opts) => {
      const book = await origBookFindOne(opts);
      if (book && opts.relations?.user) {
        book.user = usersRepo._rows.find((u) => u.id === book.user_id) || null;
      }
      return book;
    };

    const origLoanFindOne = loansRepo.findOne.bind(loansRepo);
    loansRepo.findOne = async (opts) => {
      const loan = await origLoanFindOne(opts);
      if (loan) {
        if (opts.relations?.user) {
          loan.user =
            usersRepo._rows.find((u) => u.id === loan.user_id) || null;
        }
        if (opts.relations?.book) {
          loan.book =
            booksRepo._rows.find((b) => b.id === loan.book_id) || null;
        }
      }
      return loan;
    };

    const origLoanFind = loansRepo.find.bind(loansRepo);
    loansRepo.find = async (opts) => {
      const list = await origLoanFind(opts);
      return list.map((loan) => ({
        ...loan,
        user: usersRepo._rows.find((u) => u.id === loan.user_id) || null,
        book: booksRepo._rows.find((b) => b.id === loan.book_id) || null,
      }));
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              JWT_SECRET: 'test_secret_key_for_sipustaka',
              JWT_EXPIRES_IN: '1h',
              APP_URL: 'http://localhost:8000',
            }),
          ],
        }),
        JwtModule.register({
          secret: 'test_secret_key_for_sipustaka',
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [AuthController, BooksController, LoansController],
      providers: [
        UsersService,
        AuthService,
        JwtAuthGuard,
        BooksService,
        LoansService,
        { provide: getRepositoryToken(User), useValue: usersRepo },
        { provide: getRepositoryToken(Book), useValue: booksRepo },
        { provide: getRepositoryToken(Loan), useValue: loansRepo },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers users, handles 422 validation and 409 duplicate email', async () => {
    const invalid = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: '', email: 'bukan-email', password: '123' });
    expect(invalid.status).toBe(422);
    expect(invalid.body).toHaveProperty('message');
    expect(invalid.body).toHaveProperty('errors');

    const res1 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'User Satu',
        email: 'user1@sipustaka.test',
        password: 'password123',
      });
    expect(res1.status).toBe(201);

    const dup = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'User Satu Lagi',
        email: 'user1@sipustaka.test',
        password: 'password123',
      });
    expect(dup.status).toBe(409);

    const res2 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'User Dua',
        email: 'user2@sipustaka.test',
        password: 'password123',
      });
    expect(res2.status).toBe(201);
  });

  it('logs in, checks /me, and rejects invalid/missing token with 401', async () => {
    const fail = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'user1@sipustaka.test', password: 'salah' });
    expect(fail.status).toBe(401);

    const login1 = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'user1@sipustaka.test', password: 'password123' });
    expect(login1.status).toBe(200);
    tokenUser1 = login1.body.access_token;

    const login2 = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'user2@sipustaka.test', password: 'password123' });
    expect(login2.status).toBe(200);
    tokenUser2 = login2.body.access_token;

    const noToken = await request(app.getHttpServer()).get('/api/auth/me');
    expect(noToken.status).toBe(401);

    const me = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenUser1}`);
    expect(me.status).toBe(200);
    expect(me.body.email).toBe('user1@sipustaka.test');
  });

  it('handles public book listing/detail and protected CRUD with 401/404/422', async () => {
    const unauthCreate = await request(app.getHttpServer())
      .post('/api/books')
      .send({ judul: 'Tes' });
    expect(unauthCreate.status).toBe(401);

    const invalidBook = await request(app.getHttpServer())
      .post('/api/books')
      .set('Authorization', `Bearer ${tokenUser1}`)
      .send({ judul: '' });
    expect(invalidBook.status).toBe(422);
    expect(invalidBook.body).toHaveProperty('errors');

    const created = await request(app.getHttpServer())
      .post('/api/books')
      .set('Authorization', `Bearer ${tokenUser1}`)
      .send({
        judul: 'Clean Code',
        penulis: 'Robert C. Martin',
        penerbit: 'Prentice Hall',
        tahun_terbit: 2008,
        stok: 1,
      });
    expect(created.status).toBe(201);
    bookId = created.body.id;

    const list = await request(app.getHttpServer()).get('/api/books');
    expect(list.status).toBe(200);
    expect(list.body.length).toBe(1);

    const detail = await request(app.getHttpServer()).get(
      `/api/books/${bookId}`,
    );
    expect(detail.status).toBe(200);
    expect(detail.body.judul).toBe('Clean Code');

    const notFound = await request(app.getHttpServer()).get('/api/books/999');
    expect(notFound.status).toBe(404);
  });

  it('handles loans: create, 409 out of stock, 403 other user, return, and delete', async () => {
    const loanRes = await request(app.getHttpServer())
      .post('/api/loans')
      .set('Authorization', `Bearer ${tokenUser1}`)
      .send({ book_id: bookId });
    expect(loanRes.status).toBe(201);
    expect(loanRes.body.status).toBe('Dipinjam');
    loanId = loanRes.body.id;

    // Stok habis -> 409 Conflict
    const outOfStock = await request(app.getHttpServer())
      .post('/api/loans')
      .set('Authorization', `Bearer ${tokenUser2}`)
      .send({ book_id: bookId });
    expect(outOfStock.status).toBe(409);

    // User lain ditolak 403
    const forbiddenGet = await request(app.getHttpServer())
      .get(`/api/loans/${loanId}`)
      .set('Authorization', `Bearer ${tokenUser2}`);
    expect(forbiddenGet.status).toBe(403);

    const forbiddenPatch = await request(app.getHttpServer())
      .patch(`/api/loans/${loanId}`)
      .set('Authorization', `Bearer ${tokenUser2}`)
      .send({ status: 'Dikembalikan' });
    expect(forbiddenPatch.status).toBe(403);

    const forbiddenDelete = await request(app.getHttpServer())
      .delete(`/api/loans/${loanId}`)
      .set('Authorization', `Bearer ${tokenUser2}`);
    expect(forbiddenDelete.status).toBe(403);

    // Pemilik mengubah status menjadi Dikembalikan
    const returned = await request(app.getHttpServer())
      .patch(`/api/loans/${loanId}`)
      .set('Authorization', `Bearer ${tokenUser1}`)
      .send({ status: 'Dikembalikan' });
    expect(returned.status).toBe(200);
    expect(returned.body.status).toBe('Dikembalikan');

    // Mengembalikan lagi -> 409
    const doubleReturn = await request(app.getHttpServer())
      .patch(`/api/loans/${loanId}`)
      .set('Authorization', `Bearer ${tokenUser1}`)
      .send({ status: 'Dikembalikan' });
    expect(doubleReturn.status).toBe(409);

    // Pemilik menghapus peminjamannya sendiri
    const deleted = await request(app.getHttpServer())
      .delete(`/api/loans/${loanId}`)
      .set('Authorization', `Bearer ${tokenUser1}`);
    expect(deleted.status).toBe(200);
  });

  it('revokes token on logout so subsequent requests return 401', async () => {
    const logoutRes = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${tokenUser1}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenUser1}`);
    expect(afterLogout.status).toBe(401);
  });
});
