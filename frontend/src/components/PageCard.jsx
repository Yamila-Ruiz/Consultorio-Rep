import { Card, CardContent, CardHeader, Divider } from '@mui/material';

/**
 * Contenedor estándar de cada vista (tarjeta MUI con título y acciones a la derecha).
 * @param {{ title: string, secondary?: React.ReactNode, children: React.ReactNode }} props
 */
export default function PageCard({ title, secondary, children }) {
    return (
        <Card sx={{ mb: 2 }}>
            <CardHeader
                title={title}
                action={secondary}
                slotProps={{ title: { variant: 'h3', sx: { fontWeight: 600 } } }}
                sx={{ flexWrap: 'wrap', gap: 1, '& .MuiCardHeader-action': { alignSelf: 'center', m: 0 } }}
            />
            <Divider />
            <CardContent>{children}</CardContent>
        </Card>
    );
}
