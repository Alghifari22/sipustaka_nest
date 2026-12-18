import { Dependencies, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { existsSync } from 'node:fs';
import { Book } from './book.entity';
import { deleteStoredCover } from './upload.config';

@Injectable()
@Dependencies(getRepositoryToken(Book), ConfigService)
export class BooksService {
  constructor(booksRepository, config) {
    this.booksRepository = booksRepository;
    this.config = config;
  }

  toResponse(book) {
    const appUrl = this.config.get('APP_URL') || 'http://localhost:8000';
    return {
      id: book.id,
      user_id: book.user_id,
      judul: book.judul,
      penulis: book.penulis,
      penerbit: book.penerbit,
      tahun_terbit: book.tahun_terbit,
      stok: book.stok,
      cover_name: book.cover_name,
      cover_url: book.cover_path ? `${appUrl}/api/books/${book.id}/cover` : null,
      created_at: book.created_at,
      updated_at: book.updated_at,
      user: book.user
        ? { id: book.user.id, name: book.user.name, email: book.user.email }
        : null,
    };
  }

  async findEntity(id) {
    const book = await this.booksRepository.findOne({
      where: { id: Number(id) },
      relations: { user: true },
    });
    if (!book) throw new NotFoundException('Buku tidak ditemukan');
    return book;
  }

  async findAll() {
    const books = await this.booksRepository.find({
      relations: { user: true },
      order: { created_at: 'DESC' },
    });
    return books.map((book) => this.toResponse(book));
  }

  async findOne(id) {
    return this.toResponse(await this.findEntity(id));
  }

  async create(data, userId, file) {
    const book = await this.booksRepository.save(
      this.booksRepository.create({
        judul: data.judul,
        penulis: data.penulis,
        penerbit: data.penerbit,
        tahun_terbit: Number(data.tahun_terbit),
        stok: Number(data.stok),
        user_id: Number(userId),
        cover_name: file ? file.originalname : null,
        cover_path: file ? file.path : null,
      }),
    );
    return this.findOne(book.id);
  }

  async update(id, data, file) {
    let book;
    try {
      book = await this.findEntity(id);
    } catch (error) {
      deleteStoredCover(file?.path); // buang file jika buku tidak ditemukan
      throw error;
    }

    if (data.judul !== undefined) book.judul = data.judul;
    if (data.penulis !== undefined) book.penulis = data.penulis;
    if (data.penerbit !== undefined) book.penerbit = data.penerbit;
    if (data.tahun_terbit !== undefined) {
      book.tahun_terbit = Number(data.tahun_terbit);
    }
    if (data.stok !== undefined) book.stok = Number(data.stok);

    if (file) {
      deleteStoredCover(book.cover_path); // ganti sampul lama
      book.cover_name = file.originalname;
      book.cover_path = file.path;
    } else if (data.remove_cover === '1') {
      deleteStoredCover(book.cover_path); // hapus sampul lama
      book.cover_name = null;
      book.cover_path = null;
    }

    await this.booksRepository.save(book);
    return this.findOne(book.id);
  }

  async remove(id) {
    const book = await this.findEntity(id);
    deleteStoredCover(book.cover_path);
    await this.booksRepository.remove(book);
    return { message: 'Buku berhasil dihapus' };
  }

  async findCover(id) {
    const book = await this.findEntity(id);
    if (!book.cover_path || !existsSync(book.cover_path)) {
      throw new NotFoundException('Sampul buku tidak ditemukan');
    }
    return book;
  }
}
