import { UnprocessableEntityException, ValidationPipe } from '@nestjs/common';

// Menghasilkan error 422 dengan format { message, errors } seperti Laravel
export function validationPipe(dto) {
  return new ValidationPipe({
    expectedType: dto,
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (validationErrors) => {
      const errors = {};
      validationErrors.forEach((error) => {
        errors[error.property] = Object.values(error.constraints ?? {});
      });
      return new UnprocessableEntityException({
        message: 'Data yang dikirim tidak valid',
        errors,
      });
    },
  });
}
