import {
  ConflictException,
  Dependencies,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Book } from '../books/book.entity';
import { Loan } from './loan.entity';

@Injectable()
@Dependencies(
  getRepositoryToken(Loan),
  getRepositoryToken(Book),
  ConfigService,
)
export class LoansService {
  constructor(loansRepository, booksRepository, config) {
    this.loansRepository = loansRepository;
    this.booksRepository = booksRepository;
    this.config = config;
  }

  toResponse(loan) {
    const appUrl = this.config.get('APP_URL') || 'http://localhost:8000';
    return {
      id: loan.id,
      user_id: loan.user_id,
      book_id: loan.book_id,
      tanggal_pinjam: loan.tanggal_pinjam,
      tanggal_kembali: loan.tanggal_kembali,
      status: loan.status,
      created_at: loan.created_at,
      updated_at: loan.updated_at,
      user: loan.user
        ? { id: loan.user.id, name: loan.user.name, email: loan.user.email }
        : null,
      book: loan.book
        ? {
            id: loan.book.id,
            judul: loan.book.judul,
            penulis: loan.book.penulis,
            penerbit: loan.book.penerbit,
            tahun_terbit: loan.book.tahun_terbit,
            stok: loan.book.stok,
            cover_name: loan.book.cover_name,
            cover_url: loan.book.cover_path
              ? `${appUrl}/api/books/${loan.book.id}/cover`
              : null,
          }
        : null,
    };
  }

  async findEntity(id) {
    const loan = await this.loansRepository.findOne({
      where: { id: Number(id) },
      relations: { user: true, book: true },
    });
    if (!loan) throw new NotFoundException('Data peminjaman tidak ditemukan');
    return loan;
  }

  async findOwnedLoan(id, userId) {
    const loan = await this.findEntity(id);
    if (loan.user_id !== Number(userId)) {
      throw new ForbiddenException(
        'Anda tidak memiliki izin untuk mengakses peminjaman ini',
      );
    }
    return loan;
  }

  async findAllByUser(userId) {
    const loans = await this.loansRepository.find({
      where: { user_id: Number(userId) },
      relations: { user: true, book: true },
      order: { created_at: 'DESC' },
    });
    return loans.map((loan) => this.toResponse(loan));
  }

  async findOne(id, userId) {
    return this.toResponse(await this.findOwnedLoan(id, userId));
  }

  async create(data, userId) {
    const book = await this.booksRepository.findOne({
      where: { id: Number(data.book_id) },
    });
    if (!book) {
      throw new NotFoundException('Buku tidak ditemukan');
    }
    if (book.stok <= 0) {
      throw new ConflictException('Stok buku habis, tidak dapat dipinjam');
    }

    book.stok -= 1;
    await this.booksRepository.save(book);

    const today = new Date().toISOString().slice(0, 10);
    const loan = await this.loansRepository.save(
      this.loansRepository.create({
        user_id: Number(userId),
        book_id: book.id,
        tanggal_pinjam: data.tanggal_pinjam || today,
        tanggal_kembali: data.tanggal_kembali || null,
        status: 'Dipinjam',
      }),
    );
    return this.findOne(loan.id, userId);
  }

  async update(id, data, userId) {
    const loan = await this.findOwnedLoan(id, userId);
    const targetStatus = data.status || 'Dikembalikan';

    if (targetStatus === 'Dikembalikan') {
      if (loan.status === 'Dikembalikan') {
        throw new ConflictException('Buku pada peminjaman ini sudah dikembalikan');
      }
      loan.status = 'Dikembalikan';
      loan.tanggal_kembali =
        data.tanggal_kembali ||
        loan.tanggal_kembali ||
        new Date().toISOString().slice(0, 10);

      if (loan.book) {
        loan.book.stok += 1;
        await this.booksRepository.save(loan.book);
      }
    } else if (data.tanggal_kembali !== undefined) {
      loan.tanggal_kembali = data.tanggal_kembali;
    }

    await this.loansRepository.save(loan);
    return this.findOne(loan.id, userId);
  }

  async remove(id, userId) {
    const loan = await this.findOwnedLoan(id, userId);
    if (loan.status === 'Dipinjam' && loan.book) {
      loan.book.stok += 1;
      await this.booksRepository.save(loan.book);
    }
    await this.loansRepository.remove(loan);
    return { message: 'Peminjaman berhasil dihapus' };
  }
}
