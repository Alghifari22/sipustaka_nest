import { IsDateString, IsIn, IsOptional } from 'class-validator';

export class UpdateLoanDto {
  @IsOptional()
  @IsIn(['Dipinjam', 'Dikembalikan'], {
    message: 'Status harus Dipinjam atau Dikembalikan',
  })
  status;

  @IsOptional()
  @IsDateString({}, { message: 'Format tanggal_kembali harus YYYY-MM-DD' })
  tanggal_kembali;

  // Dikirim ReactJS saat mengubah peminjaman (method spoofing)
  @IsOptional()
  @IsIn(['PATCH', 'PUT'])
  _method;
}
