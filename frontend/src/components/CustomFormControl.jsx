import { FormControl } from '@mui/material';
import { styled } from '@mui/material/styles';

/**
 * FormControl con el espaciado y fondo usados en el formulario de inicio de sesión.
 */
const CustomFormControl = styled(FormControl)(({ theme }) => ({
    marginTop: theme.spacing(1),
    marginBottom: theme.spacing(1),
    '& .MuiOutlinedInput-root': { backgroundColor: theme.palette.grey[50], borderRadius: 8 }
}));

export default CustomFormControl;
