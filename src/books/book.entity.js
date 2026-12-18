import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Loan } from '../loans/loan.entity';
import { User } from '../users/users.entity';

@Entity('books')
export class Book {
  @PrimaryGeneratedColumn()
  id;

  @Column({ type: 'varchar', length: 200 })
  judul;

  @Column({ type: 'varchar', length: 150 })
  penulis;

  @Column({ type: 'varchar', length: 150 })
  penerbit;

  @Column({ type: 'int' })
  tahun_terbit;

  @Column({ type: 'int', default: 0 })
  stok;

  // Nama asli file dan lokasi file sampul di folder uploads/covers
  @Column({ type: 'varchar', length: 255, nullable: true })
  cover_name;

  @Column({ type: 'varchar', length: 255, nullable: true })
  cover_path;

  @Column({ type: 'int', nullable: true })
  user_id;

  @CreateDateColumn()
  created_at;

  @UpdateDateColumn()
  updated_at;

  @ManyToOne(() => User, (user) => user.books, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user;

  @OneToMany(() => Loan, (loan) => loan.book)
  loans;
}
