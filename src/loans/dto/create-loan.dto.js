import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, Min } from 'class-validator';

export class CreateLoanDto {
  @Type(() => Number)
  @IsInt({ message: 'book_id harus berupa angka bulat' })
  @Min(1, { message: 'book_id wajib diisi' })
  book_id;

  @IsOptional()
  @IsDateString({}, { message: 'Format tanggal_pinjam harus YYYY-MM-DD' })
  tanggal_pinjam;

  @IsOptional()
  @IsDateString({}, { message: 'Format tanggal_kembali harus YYYY-MM-DD' })
  tanggal_kembali;
}
